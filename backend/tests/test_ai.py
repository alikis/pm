import json
import os
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app import ai
from app.ai import AIBoard, AIResponse, board_for_ai
from app.db import connect, get_board_id
from app.main import app


class FakeClient:
    """Stands in for Anthropic(); records each request and returns a canned parse result."""

    def __init__(self, parsed):
        self.calls = []
        self.parsed = parsed
        self.messages = SimpleNamespace(parse=self.parse)

    def parse(self, **kwargs):
        self.calls.append(kwargs)
        return SimpleNamespace(parsed_output=self.parsed)


def use_fake(monkeypatch, parsed):
    fake = FakeClient(parsed)
    monkeypatch.setattr(ai, "client", lambda: fake)
    return fake


def nested(client):
    """Current board in the nested form the AI sees."""
    return board_for_ai(client.get("/api/board").json())


def reply_with(board_dict, message="Done."):
    return AIResponse(message=message, board=AIBoard.model_validate(board_dict))


def titles(board, col_index):
    col = board["columns"][col_index]
    return [board["cards"][cid]["title"] for cid in col["cardIds"]]


def assert_positions_contiguous():
    conn = connect()
    rows = conn.execute("SELECT column_id, position FROM cards ORDER BY column_id, position")
    by_column = {}
    for row in rows:
        by_column.setdefault(row["column_id"], []).append(row["position"])
    conn.close()
    for positions in by_column.values():
        assert positions == list(range(len(positions)))


def test_client_reads_api_key_from_env(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    assert ai.client().api_key == "test-key"


def test_reply_only_leaves_board_unchanged(client, monkeypatch):
    before = client.get("/api/board").json()
    use_fake(monkeypatch, AIResponse(message="You have 8 cards.", board=None))
    response = client.post("/api/chat", json={"message": "How many cards?"})
    assert response.status_code == 200
    assert response.json() == {"message": "You have 8 cards.", "boardUpdated": False}
    assert client.get("/api/board").json() == before


def test_request_sends_board_history_and_message(client, monkeypatch):
    fake = use_fake(monkeypatch, AIResponse(message="Hi", board=None))
    history = [
        {"role": "user", "content": "Hello"},
        {"role": "assistant", "content": "Hi, how can I help?"},
    ]
    client.post("/api/chat", json={"message": "Add a card", "history": history})

    (call,) = fake.calls
    assert call["model"] == "claude-haiku-5-5"
    assert call["output_format"] is AIResponse
    assert call["system"] == ai.SYSTEM_PROMPT
    assert call["messages"][:2] == history
    last = call["messages"][2]
    assert last["role"] == "user"
    assert "User request: Add a card" in last["content"]
    board_json = last["content"].split("Current board:\n")[1].split("\n\nUser request")[0]
    assert json.loads(board_json) == nested(client)


def test_ai_adds_cards(client, monkeypatch):
    board = nested(client)
    board["columns"][0]["cards"].append({"id": None, "title": "AI card", "details": "From AI"})
    board["columns"][2]["cards"].insert(0, {"id": None, "title": "Second AI card", "details": ""})
    use_fake(monkeypatch, reply_with(board))

    response = client.post("/api/chat", json={"message": "Add two cards"})
    assert response.json() == {"message": "Done.", "boardUpdated": True}
    saved = client.get("/api/board").json()
    assert titles(saved, 0)[-1] == "AI card"
    assert titles(saved, 2)[0] == "Second AI card"
    assert len(saved["cards"]) == 10
    assert_positions_contiguous()


def test_ai_moves_edits_deletes_and_renames(client, monkeypatch):
    board = nested(client)
    moved = board["columns"][0]["cards"].pop(0)  # Align roadmap themes
    board["columns"][4]["cards"].insert(1, moved)
    board["columns"][1]["cards"][0]["title"] = "Prototype v2"
    deleted = board["columns"][3]["cards"].pop(0)
    board["columns"][1]["title"] = "Research"
    use_fake(monkeypatch, reply_with(board))

    assert client.post("/api/chat", json={"message": "Reorganize"}).status_code == 200
    saved = client.get("/api/board").json()
    assert titles(saved, 0) == ["Gather customer signals"]
    assert titles(saved, 4) == ["Ship marketing page", "Align roadmap themes", "Close onboarding sprint"]
    assert saved["columns"][4]["cardIds"][1] == moved["id"]  # moved card keeps its id
    assert titles(saved, 1) == ["Prototype v2"]
    assert saved["columns"][1]["title"] == "Research"
    assert deleted["id"] not in saved["cards"]
    assert len(saved["cards"]) == 7
    assert_positions_contiguous()


def invalid_boards():
    """Each case mutates a valid nested board into an invalid one."""

    def unknown_column(b):
        b["columns"][0]["id"] = "col-999"

    def missing_column(b):
        b["columns"].pop()

    def extra_column(b):
        b["columns"].append({"id": b["columns"][0]["id"], "title": "Dup", "cards": []})

    def unknown_card(b):
        b["columns"][0]["cards"][0]["id"] = "card-999"

    def duplicate_card(b):
        b["columns"][1]["cards"].append(b["columns"][0]["cards"][0])

    def empty_card_title(b):
        b["columns"][0]["cards"][0]["title"] = "  "

    def empty_column_title(b):
        b["columns"][0]["title"] = ""

    return [unknown_column, missing_column, extra_column, unknown_card,
            duplicate_card, empty_card_title, empty_column_title]


@pytest.mark.parametrize("corrupt", invalid_boards(), ids=lambda f: f.__name__)
def test_invalid_board_rejected_and_nothing_saved(client, monkeypatch, corrupt):
    before = client.get("/api/board").json()
    board = nested(client)
    board["columns"][0]["cards"].append({"id": None, "title": "Should not save", "details": ""})
    corrupt(board)
    use_fake(monkeypatch, reply_with(board))

    response = client.post("/api/chat", json={"message": "Break it"})
    assert response.status_code == 502
    assert "invalid board" in response.json()["detail"]
    assert client.get("/api/board").json() == before


def test_cannot_reference_another_users_card(client, monkeypatch):
    conn = connect()
    other_board = get_board_id(conn, "other")
    other_card = conn.execute(
        """SELECT cards.id FROM cards JOIN columns ON columns.id = cards.column_id
           WHERE columns.board_id = ? LIMIT 1""",
        (other_board,),
    ).fetchone()["id"]
    conn.commit()
    conn.close()

    board = nested(client)
    board["columns"][0]["cards"].append({"id": f"card-{other_card}", "title": "Stolen", "details": ""})
    use_fake(monkeypatch, reply_with(board))
    assert client.post("/api/chat", json={"message": "x"}).status_code == 502


def test_unusable_reply_is_an_error(client, monkeypatch):
    before = client.get("/api/board").json()
    use_fake(monkeypatch, None)  # e.g. a refusal: no parsed output
    response = client.post("/api/chat", json={"message": "x"})
    assert response.status_code == 502
    assert client.get("/api/board").json() == before


def test_chat_validates_history_roles(client, monkeypatch):
    use_fake(monkeypatch, AIResponse(message="Hi", board=None))
    response = client.post(
        "/api/chat", json={"message": "x", "history": [{"role": "system", "content": "y"}]}
    )
    assert response.status_code == 422


def test_chat_requires_sign_in():
    with TestClient(app) as anon:
        assert anon.post("/api/chat", json={"message": "x"}).status_code == 401


live = pytest.mark.skipif(
    not os.environ.get("ANTHROPIC_API_KEY"), reason="ANTHROPIC_API_KEY not set"
)


@live
def test_live_add_card(client):
    response = client.post(
        "/api/chat", json={"message": "Add a card called 'Live test card' to the Backlog column."}
    )
    assert response.status_code == 200, response.text
    assert response.json()["boardUpdated"] is True
    saved = client.get("/api/board").json()
    assert "Live test card" in titles(saved, 0)
    assert len(saved["cards"]) == 9


@live
def test_live_question_does_not_change_board(client):
    before = client.get("/api/board").json()
    response = client.post("/api/chat", json={"message": "How many cards are in Done?"})
    assert response.status_code == 200, response.text
    assert response.json()["boardUpdated"] is False
    assert "2" in response.json()["message"]
    assert client.get("/api/board").json() == before
