import sqlite3

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

from app.auth import current_user
from app.db import get_board_id, get_db

router = APIRouter(prefix="/api")


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class ColumnUpdate(CamelModel):
    title: str = Field(min_length=1)


class CardCreate(CamelModel):
    column_id: str
    title: str = Field(min_length=1)
    details: str = ""


class CardUpdate(CamelModel):
    title: str = Field(min_length=1)
    details: str = ""


class CardMove(CamelModel):
    column_id: str
    position: int = Field(ge=0)


def board_id_dep(
    username: str = Depends(current_user), conn: sqlite3.Connection = Depends(get_db)
) -> int:
    return get_board_id(conn, username)


def parse_id(value: str, prefix: str) -> int:
    """Convert an API id like 'card-12' to 12; anything else is a 404."""
    number = value.removeprefix(f"{prefix}-")
    if number == value or not number.isdigit():
        raise HTTPException(status_code=404, detail="Not found")
    return int(number)


def own_column(conn: sqlite3.Connection, board_id: int, column_id: str) -> int:
    cid = parse_id(column_id, "col")
    row = conn.execute(
        "SELECT id FROM columns WHERE id = ? AND board_id = ?", (cid, board_id)
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Column not found")
    return cid


def own_card(conn: sqlite3.Connection, board_id: int, card_id: str) -> sqlite3.Row:
    cid = parse_id(card_id, "card")
    row = conn.execute(
        """SELECT cards.id, cards.column_id FROM cards
           JOIN columns ON columns.id = cards.column_id
           WHERE cards.id = ? AND columns.board_id = ?""",
        (cid, board_id),
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Card not found")
    return row


def column_card_ids(conn: sqlite3.Connection, column_id: int) -> list[int]:
    rows = conn.execute(
        "SELECT id FROM cards WHERE column_id = ? ORDER BY position", (column_id,)
    )
    return [row["id"] for row in rows]


def write_positions(conn: sqlite3.Connection, column_id: int, card_ids: list[int]) -> None:
    conn.executemany(
        "UPDATE cards SET column_id = ?, position = ? WHERE id = ?",
        [(column_id, pos, cid) for pos, cid in enumerate(card_ids)],
    )


def load_board(conn: sqlite3.Connection, board_id: int) -> dict:
    columns = conn.execute(
        "SELECT id, title FROM columns WHERE board_id = ? ORDER BY position", (board_id,)
    ).fetchall()
    cards = conn.execute(
        """SELECT cards.id, cards.column_id, cards.title, cards.details FROM cards
           JOIN columns ON columns.id = cards.column_id
           WHERE columns.board_id = ? ORDER BY cards.position""",
        (board_id,),
    ).fetchall()
    return {
        "columns": [
            {
                "id": f"col-{col['id']}",
                "title": col["title"],
                "cardIds": [f"card-{c['id']}" for c in cards if c["column_id"] == col["id"]],
            }
            for col in columns
        ],
        "cards": {
            f"card-{c['id']}": {
                "id": f"card-{c['id']}",
                "title": c["title"],
                "details": c["details"],
            }
            for c in cards
        },
    }


@router.get("/board")
def get_board(
    board_id: int = Depends(board_id_dep), conn: sqlite3.Connection = Depends(get_db)
):
    return load_board(conn, board_id)


@router.put("/columns/{column_id}")
def rename_column(
    column_id: str,
    body: ColumnUpdate,
    board_id: int = Depends(board_id_dep),
    conn: sqlite3.Connection = Depends(get_db),
):
    cid = own_column(conn, board_id, column_id)
    conn.execute("UPDATE columns SET title = ? WHERE id = ?", (body.title, cid))
    return load_board(conn, board_id)


@router.post("/cards")
def create_card(
    body: CardCreate,
    board_id: int = Depends(board_id_dep),
    conn: sqlite3.Connection = Depends(get_db),
):
    cid = own_column(conn, board_id, body.column_id)
    position = len(column_card_ids(conn, cid))
    conn.execute(
        "INSERT INTO cards (column_id, title, details, position) VALUES (?, ?, ?, ?)",
        (cid, body.title, body.details, position),
    )
    return load_board(conn, board_id)


@router.put("/cards/{card_id}")
def update_card(
    card_id: str,
    body: CardUpdate,
    board_id: int = Depends(board_id_dep),
    conn: sqlite3.Connection = Depends(get_db),
):
    card = own_card(conn, board_id, card_id)
    conn.execute(
        "UPDATE cards SET title = ?, details = ? WHERE id = ?",
        (body.title, body.details, card["id"]),
    )
    return load_board(conn, board_id)


@router.post("/cards/{card_id}/move")
def move_card(
    card_id: str,
    body: CardMove,
    board_id: int = Depends(board_id_dep),
    conn: sqlite3.Connection = Depends(get_db),
):
    card = own_card(conn, board_id, card_id)
    target = own_column(conn, board_id, body.column_id)
    source = card["column_id"]

    target_ids = [i for i in column_card_ids(conn, target) if i != card["id"]]
    target_ids.insert(min(body.position, len(target_ids)), card["id"])
    if source != target:
        write_positions(conn, source, [i for i in column_card_ids(conn, source) if i != card["id"]])
    write_positions(conn, target, target_ids)
    return load_board(conn, board_id)


@router.delete("/cards/{card_id}")
def delete_card(
    card_id: str,
    board_id: int = Depends(board_id_dep),
    conn: sqlite3.Connection = Depends(get_db),
):
    card = own_card(conn, board_id, card_id)
    conn.execute("DELETE FROM cards WHERE id = ?", (card["id"],))
    remaining = column_card_ids(conn, card["column_id"])
    write_positions(conn, card["column_id"], remaining)
    return load_board(conn, board_id)
