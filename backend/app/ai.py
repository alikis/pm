import json
import sqlite3
from typing import Literal

from anthropic import Anthropic
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.board import board_id_dep, load_board, parse_id
from app.db import get_db

# Cheapest current model, chosen to keep API cost low.
MODEL = "claude-haiku-5-5"

SYSTEM_PROMPT = """You are the assistant inside a Kanban board app. The user's board is given \
as JSON with each request: columns in order, each with its cards in order.

Always answer the user in `message`, briefly.

If the user asks you to change the board (create, edit, move, or delete cards, or rename \
columns), return the complete updated board in `board`. Otherwise set `board` to null.

Rules for `board`:
- Include every column, with its existing id, in the same order. You may change a column's \
title, but never add or remove columns.
- Include every card that should remain. Keep the existing id of each card you keep, edit, or \
move. Use id null for new cards. Leave out cards that should be deleted.
- A card's position in its column's `cards` list is its order on the board.
- Card titles must not be empty. Use details "" if there are none."""

router = APIRouter(prefix="/api")


class AICard(BaseModel):
    id: str | None
    title: str
    details: str


class AIColumn(BaseModel):
    id: str
    title: str
    cards: list[AICard]


class AIBoard(BaseModel):
    columns: list[AIColumn]


class AIResponse(BaseModel):
    message: str
    board: AIBoard | None


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    message: str
    history: list[ChatTurn] = []


def client() -> Anthropic:
    # Reads ANTHROPIC_API_KEY from the environment.
    return Anthropic()


def board_for_ai(board: dict) -> dict:
    """Nested form of BoardData: each column lists its cards in order."""
    return {
        "columns": [
            {
                "id": col["id"],
                "title": col["title"],
                "cards": [board["cards"][cid] for cid in col["cardIds"]],
            }
            for col in board["columns"]
        ]
    }


def ask_about_board(board: dict, history: list[ChatTurn], message: str):
    """Ask the model, returning the parsed message (with `.parsed_output` and `.usage`)."""
    prompt = f"Current board:\n{json.dumps(board_for_ai(board))}\n\nUser request: {message}"
    return client().messages.parse(
        model=MODEL,
        max_tokens=8000,
        output_config={"effort": "low"},
        system=SYSTEM_PROMPT,
        messages=[*(turn.model_dump() for turn in history), {"role": "user", "content": prompt}],
        output_format=AIResponse,
    )


def invalid(reason: str) -> HTTPException:
    return HTTPException(status_code=502, detail=f"AI returned an invalid board: {reason}")


def apply_board(conn: sqlite3.Connection, board_id: int, current: dict, new: AIBoard) -> None:
    """Validate the AI's full board against the current one, then write it."""
    if sorted(c.id for c in new.columns) != sorted(c["id"] for c in current["columns"]):
        raise invalid("columns must match the existing columns")
    kept = [card.id for col in new.columns for card in col.cards if card.id is not None]
    if len(kept) != len(set(kept)):
        raise invalid("a card appears more than once")
    if not set(kept) <= current["cards"].keys():
        raise invalid("unknown card id")
    if any(not col.title.strip() for col in new.columns) or any(
        not card.title.strip() for col in new.columns for card in col.cards
    ):
        raise invalid("titles must not be empty")

    for col in new.columns:
        column_id = parse_id(col.id, "col")
        conn.execute("UPDATE columns SET title = ? WHERE id = ?", (col.title, column_id))
        for position, card in enumerate(col.cards):
            if card.id is None:
                conn.execute(
                    "INSERT INTO cards (column_id, title, details, position) VALUES (?, ?, ?, ?)",
                    (column_id, card.title, card.details, position),
                )
            else:
                conn.execute(
                    "UPDATE cards SET column_id = ?, title = ?, details = ?, position = ? WHERE id = ?",
                    (column_id, card.title, card.details, position, parse_id(card.id, "card")),
                )
    for card_id in current["cards"].keys() - set(kept):
        conn.execute("DELETE FROM cards WHERE id = ?", (parse_id(card_id, "card"),))


@router.post("/chat")
def chat(
    body: ChatRequest,
    board_id: int = Depends(board_id_dep),
    conn: sqlite3.Connection = Depends(get_db),
):
    current = load_board(conn, board_id)
    reply = ask_about_board(current, body.history, body.message).parsed_output
    if reply is None:
        raise HTTPException(status_code=502, detail="AI did not return a usable reply")
    if reply.board is not None:
        apply_board(conn, board_id, current, reply.board)
    return {"message": reply.message, "boardUpdated": reply.board is not None}
