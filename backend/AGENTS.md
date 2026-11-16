# Backend

FastAPI app, Python 3.13, managed with `uv`.

## Structure

- `app/main.py` - FastAPI app. API routes live under `/api`; everything else is served from `static/` (mounted last so API routes take precedence)
- `static/` - the Next.js static export served at `/`; copied in by the Docker build, gitignored. Override the location with the `STATIC_DIR` env var
- `tests/` - pytest tests using FastAPI `TestClient`; `conftest.py` points `STATIC_DIR` at a fake export in a temp dir
- `data/` - runtime data (SQLite DB, later), mounted as a Docker volume, gitignored

## Routes

- `GET /api/health` - returns `{"status": "ok"}`

## Commands

- `uv sync` - install deps
- `uv run pytest` - run tests
- `uv run uvicorn app.main:app --reload` - run locally on port 8000
