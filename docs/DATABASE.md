# Database

SQLite through Python's standard `sqlite3` module, no ORM. The full schema is in [schema.json](schema.json).

## Tables

```
users 1──1 boards 1──* columns 1──* cards
```

- `users` - `id`, `username`. No password column: the MVP checks hardcoded credentials. A `password_hash` column can be added when real accounts arrive.
- `boards` - one per user (`user_id` is `UNIQUE`). Dropping that constraint is the only change needed for several boards per user.
- `columns` - `board_id`, `title`, `position`.
- `cards` - `column_id`, `title`, `details`, `position`.

Foreign keys cascade on delete, and `PRAGMA foreign_keys = ON` is set on every connection (SQLite has it off by default).

## Ordering

Columns and cards carry an integer `position` (0, 1, 2, ...) within their parent. Moving a card rewrites the positions of the affected column(s) inside one transaction. Boards are small, so this is cheap and keeps positions contiguous.

## Ids

Primary keys are SQLite integers. The API exposes them as `col-<id>` and `card-<id>` because the frontend's drag and drop uses one id space for columns and cards, so a column and a card must never share an id. The backend strips the prefix when it receives an id.

## Creation and seeding

- The file is `backend/data/kanban.db` (override with the `DB_PATH` env var). `backend/data` is a Docker volume, so data survives container restarts.
- On startup the backend runs `CREATE TABLE IF NOT EXISTS` for every table, so a missing database is created automatically.
- A user's board is created on their first board request: five columns (Backlog, Discovery, In Progress, Review, Done) plus the eight sample cards from the current demo. Columns are fixed: they can be renamed but not added or removed.

## AI board updates (Part 9)

The AI returns a full board. The backend applies it in one transaction against the user's existing board:

- Column titles are updated; column ids must match the existing columns.
- Cards with an existing id are updated (title, details, column, position).
- Cards without an id are inserted.
- Existing cards missing from the response are deleted.

If validation fails, nothing is written.
