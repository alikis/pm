# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A Kanban board with AI chat. Runs as a single Docker container: FastAPI serves both the REST API and the Next.js static export at `/`. Auth is hardcoded (`user` / `password`). One board per user, backed by SQLite.

## Running

Requires Docker and `ANTHROPIC_API_KEY` in `.env` at the project root.

```bash
./scripts/start.sh   # builds image and starts container at http://localhost:8000
./scripts/stop.sh
```

For local development without Docker:

```bash
# Backend (from backend/)
uv run uvicorn app.main:app --reload --port 8000

# Frontend (from frontend/) — dev server proxies to backend
npm run dev
```

## Commands

**Frontend** (`cd frontend`):
```bash
npm test                # unit tests (vitest)
npm run test:unit:watch # vitest in watch mode
npm run test:e2e        # playwright e2e tests
npm run lint            # eslint
npm run build           # Next.js static export (output: out/)
```

**Backend** (`cd backend`):
```bash
uv run pytest                        # all tests
uv run pytest tests/test_board.py    # single test file
uv run pytest -k test_name           # single test by name
```

## Architecture

### Request flow

1. Browser hits FastAPI (port 8000)
2. API routes (`/api/*`) handled by FastAPI routers
3. Everything else served from the Next.js static export (`backend/static/`)

### Backend (`backend/app/`)

- **`db.py`** — SQLite schema, `get_db()` FastAPI dependency (one connection per request, auto-commit), `get_board_id()` creates user + seeded board on first visit
- **`auth.py`** — session-based auth via `itsdangerous` middleware; `current_user` dependency raises 401 if not signed in
- **`board.py`** — CRUD for columns and cards; every mutation endpoint returns the full `BoardData` shape; IDs are prefixed strings (`col-{n}`, `card-{n}`)
- **`ai.py`** — `POST /api/chat`; loads the current board, calls Claude with structured output (`messages.parse()`), validates then writes the AI's board diff; uses `claude-haiku-5-5` with `effort: "low"` to keep API costs down

### Frontend (`frontend/src/`)

- **`app/page.tsx`** — auth gate: shows `LoginForm` or `KanbanBoard`
- **`lib/kanban.ts`** — pure board-state logic (`moveCard`, etc.); `BoardData` is normalized: `{ columns: Column[], cards: Record<string, Card> }` where `Column.cardIds` holds ordered IDs
- **`lib/api.ts`** — all fetch calls to the backend
- **`lib/auth.ts`** — login/logout/session helpers
- **`components/`** — `KanbanBoard` owns all board state; `ChatSidebar` sends messages and applies AI-triggered board updates

### AI integration

The AI endpoint receives full conversation history from the client. The model returns either `{ message, board: null }` (chat only) or `{ message, board: {...} }` (chat + board update). `apply_board()` in `ai.py` validates the AI's response before writing to the DB — it checks that column IDs match, no duplicate cards, and all card IDs are known.

### Docker build

Multi-stage Dockerfile: stage 1 builds the Next.js static export; stage 2 is the Python image that copies in the `out/` directory as `backend/static/`.

## Coding standards (from AGENTS.md)

- Latest library versions, idiomatic patterns
- Simple over clever — no over-engineering, no unnecessary defensive code
- No emojis, minimal comments
- Identify root cause before fixing; prove with evidence
