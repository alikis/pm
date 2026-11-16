# Backend

FastAPI app, Python 3.13, managed with `uv`.

## Structure

- `app/main.py` - FastAPI app. Adds `SessionMiddleware` (signed cookie, secret from `SESSION_SECRET` env var, dev default). API routes live under `/api`; everything else is served from `static/` (mounted last so API routes take precedence)
- `app/auth.py` - hardcoded credentials (`user`/`password`), auth routes, and the `current_user` dependency for protected routes
- `static/` - the Next.js static export served at `/`; copied in by the Docker build, gitignored. Override the location with the `STATIC_DIR` env var
- `tests/` - pytest tests using FastAPI `TestClient`; `conftest.py` points `STATIC_DIR` at a fake export in a temp dir
- `data/` - runtime data (SQLite DB, later), mounted as a Docker volume, gitignored

## Routes

- `GET /api/health` - returns `{"status": "ok"}`
- `POST /api/auth/login` - body `{username, password}`; sets session, returns `{username}` or 401
- `POST /api/auth/logout` - clears session
- `GET /api/auth/me` - returns `{username}` or 401

## Commands

- `uv sync` - install deps
- `uv run pytest` - run tests
- `uv run uvicorn app.main:app --reload` - run locally on port 8000
