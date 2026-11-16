# Backend

FastAPI app, Python 3.13, managed with `uv`.

## Structure

- `app/main.py` - FastAPI app. Adds `SessionMiddleware` (signed cookie, secret from `SESSION_SECRET` env var, dev default). API routes live under `/api`; everything else is served from `static/` (mounted last so API routes take precedence)
- `app/auth.py` - hardcoded credentials (`user`/`password`), auth routes, and the `current_user` dependency for protected routes
- `app/db.py` - SQLite via `sqlite3`: schema (created on startup), `get_db` per-request connection dependency, `get_board_id` which creates the user and a seeded default board on first access. Path from `DB_PATH` env var, default `data/kanban.db`. See `docs/DATABASE.md`
- `app/ai.py` - AI chat. Anthropic client (`anthropic` SDK, key from `ANTHROPIC_API_KEY`), model `claude-haiku-5-5` at `low` effort (cheapest). Sends the system prompt, chat history, and the current board as nested JSON (columns containing ordered cards); `messages.parse` returns `AIResponse {message, board | null}`. `apply_board` validates a returned full board (same columns, known unique card ids, non-empty titles) before writing anything, then updates/inserts/deletes cards in one transaction
- `app/board.py` - board routes. Ids are exposed as `col-<n>` / `card-<n>`; anything not owned by the signed-in user's board is a 404. Every mutation returns the full board
- `static/` - the Next.js static export served at `/`; copied in by the Docker build, gitignored. Override the location with the `STATIC_DIR` env var
- `tests/` - pytest tests using FastAPI `TestClient`; `conftest.py` points `STATIC_DIR` at a fake export, gives every test its own temp DB, and provides a signed-in `client` fixture
- `data/` - runtime data (`kanban.db`), mounted as a Docker volume, gitignored

## Routes

- `GET /api/health` - returns `{"status": "ok"}`
- `POST /api/auth/login` - body `{username, password}`; sets session, returns `{username}` or 401
- `POST /api/auth/logout` - clears session
- `GET /api/auth/me` - returns `{username}` or 401

Board routes (require sign-in, return the full `BoardData` board):

- `GET /api/board`
- `PUT /api/columns/{columnId}` - body `{title}`
- `POST /api/cards` - body `{columnId, title, details?}`; appends to the column
- `PUT /api/cards/{cardId}` - body `{title, details?}`
- `POST /api/cards/{cardId}/move` - body `{columnId, position}`; position past the end appends
- `DELETE /api/cards/{cardId}`

AI route (requires sign-in):

- `POST /api/chat` - body `{message, history?: [{role: "user"|"assistant", content}]}`; returns `{message, boardUpdated}`. 502 if the AI's reply is unusable or its board is invalid (nothing is written)

## Commands

- `uv sync` - install deps
- `uv run pytest` - run tests (live Anthropic API tests are skipped without a key)
- `uv run --env-file ../.env pytest` - run tests including live Anthropic API tests (these cost money)
- `uv run uvicorn app.main:app --reload` - run locally on port 8000
