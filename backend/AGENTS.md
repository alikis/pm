# Backend

FastAPI app, Python 3.13, managed with `uv`.

## Structure

- `app/main.py` - FastAPI app. API routes live under `/api`; everything else is served from `static/` (mounted last so API routes take precedence)
- `static/` - static site served at `/` (placeholder hello world page for now; replaced by the Next.js export in Part 3)
- `tests/` - pytest tests using FastAPI `TestClient`
- `data/` - runtime data (SQLite DB, later), mounted as a Docker volume, gitignored

## Routes

- `GET /api/health` - returns `{"status": "ok"}`

## Commands

- `uv sync` - install deps
- `uv run pytest` - run tests
- `uv run uvicorn app.main:app --reload` - run locally on port 8000
