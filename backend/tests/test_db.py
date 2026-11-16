from app.db import connect, get_board_id, init_db


def count(table):
    conn = connect()
    n = conn.execute(f"SELECT count(*) FROM {table}").fetchone()[0]
    conn.close()
    return n


def test_init_creates_database_file(temp_db):
    assert not temp_db.exists()
    init_db()
    assert temp_db.exists()


def test_init_is_idempotent_and_keeps_data():
    init_db()
    conn = connect()
    get_board_id(conn, "user")
    conn.commit()
    conn.close()
    init_db()
    assert count("cards") == 8


def test_board_seeded_once_per_user():
    init_db()
    conn = connect()
    first = get_board_id(conn, "user")
    second = get_board_id(conn, "user")
    conn.commit()
    conn.close()
    assert first == second
    assert count("boards") == 1
    assert count("columns") == 5
    assert count("cards") == 8


def test_each_user_gets_own_board():
    init_db()
    conn = connect()
    a = get_board_id(conn, "user")
    b = get_board_id(conn, "other")
    conn.commit()
    conn.close()
    assert a != b
    assert count("columns") == 10


def test_deleting_user_cascades():
    init_db()
    conn = connect()
    get_board_id(conn, "user")
    conn.execute("DELETE FROM users")
    conn.commit()
    conn.close()
    assert count("boards") == 0
    assert count("columns") == 0
    assert count("cards") == 0
