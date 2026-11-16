import pytest
from fastapi.testclient import TestClient

from app.db import connect, get_board_id
from app.main import app


def column(board, index):
    return board["columns"][index]


def titles(board, col_index):
    col = column(board, col_index)
    return [board["cards"][cid]["title"] for cid in col["cardIds"]]


def assert_positions_contiguous():
    """Every column's card positions are exactly 0..n-1."""
    conn = connect()
    rows = conn.execute("SELECT column_id, position FROM cards ORDER BY column_id, position")
    by_column = {}
    for row in rows:
        by_column.setdefault(row["column_id"], []).append(row["position"])
    conn.close()
    for positions in by_column.values():
        assert positions == list(range(len(positions)))


def test_get_board_seeded(client):
    board = client.get("/api/board").json()
    assert [c["title"] for c in board["columns"]] == [
        "Backlog", "Discovery", "In Progress", "Review", "Done",
    ]
    assert len(board["cards"]) == 8
    assert titles(board, 0) == ["Align roadmap themes", "Gather customer signals"]
    assert all(c["id"].startswith("col-") for c in board["columns"])
    assert all(cid.startswith("card-") for cid in board["cards"])


def test_board_persists_across_clients(client):
    col = column(client.get("/api/board").json(), 0)
    client.put(f"/api/columns/{col['id']}", json={"title": "Ideas"})
    with TestClient(app) as other:
        other.post("/api/auth/login", json={"username": "user", "password": "password"})
        assert column(other.get("/api/board").json(), 0)["title"] == "Ideas"


def test_concurrent_requests(client):
    # FastAPI may run the DB dependency and the route on different worker threads.
    from concurrent.futures import ThreadPoolExecutor

    with ThreadPoolExecutor(max_workers=8) as pool:
        codes = list(pool.map(lambda _: client.get("/api/board").status_code, range(40)))
    assert codes == [200] * 40


def test_rename_column(client):
    col = column(client.get("/api/board").json(), 1)
    board = client.put(f"/api/columns/{col['id']}", json={"title": "Research"}).json()
    assert column(board, 1)["title"] == "Research"


def test_rename_column_empty_title_rejected(client):
    col = column(client.get("/api/board").json(), 1)
    assert client.put(f"/api/columns/{col['id']}", json={"title": ""}).status_code == 422


def test_create_card_appends_to_column(client):
    col = column(client.get("/api/board").json(), 0)
    board = client.post(
        "/api/cards", json={"columnId": col["id"], "title": "New", "details": "Notes"}
    ).json()
    assert titles(board, 0)[-1] == "New"
    new_id = column(board, 0)["cardIds"][-1]
    assert board["cards"][new_id]["details"] == "Notes"


def test_create_card_details_optional(client):
    col = column(client.get("/api/board").json(), 3)
    board = client.post("/api/cards", json={"columnId": col["id"], "title": "Bare"}).json()
    new_id = column(board, 3)["cardIds"][-1]
    assert board["cards"][new_id]["details"] == ""


def test_create_card_empty_title_rejected(client):
    col = column(client.get("/api/board").json(), 0)
    response = client.post("/api/cards", json={"columnId": col["id"], "title": ""})
    assert response.status_code == 422


def test_update_card(client):
    card_id = column(client.get("/api/board").json(), 0)["cardIds"][0]
    board = client.put(
        f"/api/cards/{card_id}", json={"title": "Changed", "details": "New details"}
    ).json()
    assert board["cards"][card_id] == {
        "id": card_id, "title": "Changed", "details": "New details",
    }


def test_delete_card_compacts_positions(client):
    board = client.get("/api/board").json()
    first = column(board, 0)["cardIds"][0]
    board = client.delete(f"/api/cards/{first}").json()
    assert first not in board["cards"]
    assert titles(board, 0) == ["Gather customer signals"]
    assert_positions_contiguous()
    # New card goes to the end, after the remaining one.
    board = client.post(
        "/api/cards", json={"columnId": column(board, 0)["id"], "title": "Last"}
    ).json()
    assert titles(board, 0) == ["Gather customer signals", "Last"]


def test_move_within_column(client):
    board = client.get("/api/board").json()
    col = column(board, 0)
    board = client.post(
        f"/api/cards/{col['cardIds'][0]}/move", json={"columnId": col["id"], "position": 1}
    ).json()
    assert titles(board, 0) == ["Gather customer signals", "Align roadmap themes"]


def test_move_across_columns_to_middle(client):
    board = client.get("/api/board").json()
    card_id = column(board, 0)["cardIds"][0]
    target = column(board, 2)
    board = client.post(
        f"/api/cards/{card_id}/move", json={"columnId": target["id"], "position": 1}
    ).json()
    assert titles(board, 0) == ["Gather customer signals"]
    assert titles(board, 2) == [
        "Refine status language", "Align roadmap themes", "Design card layout",
    ]


def test_move_position_past_end_appends(client):
    board = client.get("/api/board").json()
    card_id = column(board, 0)["cardIds"][0]
    target = column(board, 4)
    board = client.post(
        f"/api/cards/{card_id}/move", json={"columnId": target["id"], "position": 99}
    ).json()
    assert titles(board, 4)[-1] == "Align roadmap themes"


def test_move_to_empty_column(client):
    board = client.get("/api/board").json()
    review = column(board, 3)
    client.delete(f"/api/cards/{review['cardIds'][0]}")
    card_id = column(board, 0)["cardIds"][1]
    board = client.post(
        f"/api/cards/{card_id}/move", json={"columnId": review["id"], "position": 0}
    ).json()
    assert titles(board, 3) == ["Gather customer signals"]
    assert titles(board, 0) == ["Align roadmap themes"]


def test_moves_keep_positions_contiguous(client):
    board = client.get("/api/board").json()
    # Move one card out of a two-card column, then append to the source column.
    client.post(
        f"/api/cards/{column(board, 0)['cardIds'][0]}/move",
        json={"columnId": column(board, 4)["id"], "position": 0},
    )
    board = client.post(
        "/api/cards", json={"columnId": column(board, 0)["id"], "title": "Appended"}
    ).json()
    assert titles(board, 0) == ["Gather customer signals", "Appended"]
    assert_positions_contiguous()


def test_move_negative_position_rejected(client):
    board = client.get("/api/board").json()
    col = column(board, 0)
    response = client.post(
        f"/api/cards/{col['cardIds'][0]}/move", json={"columnId": col["id"], "position": -1}
    )
    assert response.status_code == 422


@pytest.mark.parametrize("bad_id", ["999", "card-999", "col-1", "card-abc"])
def test_unknown_card_id_404(client, bad_id):
    assert client.put(f"/api/cards/{bad_id}", json={"title": "x"}).status_code == 404
    assert client.delete(f"/api/cards/{bad_id}").status_code == 404


@pytest.mark.parametrize("bad_id", ["999", "col-999", "card-1"])
def test_unknown_column_id_404(client, bad_id):
    assert client.put(f"/api/columns/{bad_id}", json={"title": "x"}).status_code == 404
    assert client.post("/api/cards", json={"columnId": bad_id, "title": "x"}).status_code == 404


def other_users_board():
    conn = connect()
    board_id = get_board_id(conn, "other")
    column_id = conn.execute(
        "SELECT id FROM columns WHERE board_id = ? ORDER BY position", (board_id,)
    ).fetchone()["id"]
    card_id = conn.execute(
        "SELECT id FROM cards WHERE column_id = ?", (column_id,)
    ).fetchone()["id"]
    conn.commit()
    conn.close()
    return f"col-{column_id}", f"card-{card_id}"


def test_cannot_touch_other_users_board(client):
    own = client.get("/api/board").json()
    own_col = column(own, 0)["id"]
    col_id, card_id = other_users_board()

    assert client.put(f"/api/columns/{col_id}", json={"title": "x"}).status_code == 404
    assert client.post("/api/cards", json={"columnId": col_id, "title": "x"}).status_code == 404
    assert client.put(f"/api/cards/{card_id}", json={"title": "x"}).status_code == 404
    assert client.delete(f"/api/cards/{card_id}").status_code == 404
    move = {"columnId": own_col, "position": 0}
    assert client.post(f"/api/cards/{card_id}/move", json=move).status_code == 404
    # Moving own card into someone else's column is also refused.
    own_card = column(own, 0)["cardIds"][0]
    move = {"columnId": col_id, "position": 0}
    assert client.post(f"/api/cards/{own_card}/move", json=move).status_code == 404
    assert card_id not in client.get("/api/board").json()["cards"]


@pytest.mark.parametrize(
    "method,path,body",
    [
        ("get", "/api/board", None),
        ("put", "/api/columns/col-1", {"title": "x"}),
        ("post", "/api/cards", {"columnId": "col-1", "title": "x"}),
        ("put", "/api/cards/card-1", {"title": "x"}),
        ("post", "/api/cards/card-1/move", {"columnId": "col-1", "position": 0}),
        ("delete", "/api/cards/card-1", None),
    ],
)
def test_requires_sign_in(method, path, body):
    with TestClient(app) as anon:
        kwargs = {"json": body} if body is not None else {}
        assert getattr(anon, method)(path, **kwargs).status_code == 401
