# Project Plan

Each part has a checklist (checked off by the agent as work completes), tests, and success criteria. Do not start a part until the previous part's success criteria are met. Parts marked "User sign-off" require explicit user approval before moving on.

## Key decisions

- Frontend: Next.js static export (`output: "export"`), built in a Docker build stage and served by FastAPI at `/`. No Next.js server features.
- Backend: FastAPI, Python managed with `uv`. Single container, single port (8000).
- Auth: backend validates hardcoded credentials (`user` / `password`) and sets a signed session cookie. All board API routes resolve the user from the cookie.
- Database: SQLite via the standard library `sqlite3` module (no ORM). DB file in `backend/data/` (mounted as a Docker volume so it persists). Created and seeded on startup if missing.
- AI: Anthropic API via the official `anthropic` Python SDK, model `claude-haiku-5-5` at `low` effort (switched from OpenRouter / `openai/gpt-oss-120b` at the user's request in Part 8; Haiku chosen to keep cost as low as possible within a $5 credit). Structured Outputs return a reply plus an optional full replacement board, which the backend validates and saves.
- Tests: Vitest for frontend units, pytest for backend, Playwright for end-to-end. From Part 4 onward, Playwright runs the built static export on the real FastAPI backend (the same stack as the container, without a Docker rebuild per run).

## Part 1: Plan

- [x] Review AGENTS.md and existing frontend code
- [x] Enrich this document with substeps, tests, and success criteria
- [x] Create `frontend/AGENTS.md` describing the existing frontend
- [x] User reviews and approves this plan (User sign-off)

Success criteria: user approves the plan.

## Part 2: Scaffolding

- [x] `backend/pyproject.toml` managed by `uv` (fastapi, uvicorn; pytest, httpx2 as dev deps)
- [x] `backend/app/main.py`: FastAPI app with `GET /api/health` returning `{"status": "ok"}` and serving a placeholder `static/index.html` at `/`
- [x] `Dockerfile` at project root: Python base image with `uv`, installs deps from lockfile, runs uvicorn on port 8000
- [x] `.dockerignore` (node_modules, .next, .venv, data, .env)
- [x] `scripts/start.sh` (Mac/Linux) and `scripts/start.ps1` (Windows): build image and run container detached on port 8000 with `.env` passed in and a volume for `backend/data`
- [x] `scripts/stop.sh` and `scripts/stop.ps1`: stop and remove the container
- [x] Placeholder HTML page that calls `/api/health` with fetch and displays the result
- [x] Update `backend/AGENTS.md` and `scripts/AGENTS.md`
- [x] Minimal root README with start/stop instructions

Tests:
- pytest: `/api/health` returns 200 and the expected JSON; `/` returns HTML

Success criteria:
- `scripts/start.sh` builds and runs the container; http://localhost:8000 shows the hello world page with the health result fetched from the API
- `scripts/stop.sh` stops the container cleanly
- pytest passes

## Part 3: Add in Frontend

- [x] Set `output: "export"` in `frontend/next.config.ts`
- [x] Multi-stage Dockerfile: Node stage runs `npm ci && npm run build`; Python stage copies `frontend/out` into the backend's static directory
- [x] FastAPI serves the static export at `/` (API routes under `/api` take precedence)
- [x] Add card editing (title and details) to the frontend, since it is a business requirement the demo lacks
- [x] Remove placeholder HTML from Part 2
- [x] Playwright dev server moved to port 3100 (port 3000 is commonly taken, e.g. by Grafana)

Tests:
- Vitest: existing tests pass; add tests for card editing
- Playwright: existing tests pass; add a test for editing a card
- pytest: `/` serves the built `index.html` and static assets resolve

Success criteria:
- The Kanban board renders at http://localhost:8000 from the container
- All unit and e2e tests pass

## Part 4: Fake user sign in

- [x] Backend: `POST /api/auth/login` validates `user`/`password` and sets a signed HTTP-only session cookie; `POST /api/auth/logout` clears it; `GET /api/auth/me` returns the current user or 401
- [x] Session secret from env var with a fixed dev default
- [x] Frontend: on load, call `/api/auth/me`; show a login form if 401, the board if signed in
- [x] Login form shows an error on bad credentials
- [x] Logout button in the board header returns to the login form
- [x] Playwright now builds the static export and serves it from the real FastAPI backend on port 8100 (same stack as the container), since auth needs the backend

Tests:
- pytest: login success sets cookie; wrong credentials return 401; `me` with/without cookie; logout clears session
- Vitest: login form renders, submits, shows error on failure; logout calls API
- Playwright: unauthenticated visit shows login; bad credentials show error; good credentials show board; logout returns to login; reload keeps session

Success criteria:
- Board is not visible without signing in; sign in and out work end to end in the container
- All tests pass

## Part 5: Database modeling

- [x] Propose schema: `users`, `boards` (one per user for MVP), `columns` (board_id, title, position), `cards` (column_id, title, details, position)
- [x] Save schema as JSON in `docs/schema.json`
- [x] Document approach in `docs/DATABASE.md`: tables, ordering via integer positions, creation and seeding on startup, how the board maps to the frontend `BoardData` shape
- [x] User reviews and approves schema (User sign-off)

Success criteria: user approves the schema and documentation.

## Part 6: Backend

- [x] `backend/app/db.py`: connect, create tables if missing, seed user `user` with a default board (five columns, sample cards matching the current demo data)
- [x] `GET /api/board`: returns the signed-in user's board in the frontend `BoardData` shape
- [x] `PUT /api/columns/{id}`: rename column
- [x] `POST /api/cards`: create card in a column
- [x] `PUT /api/cards/{id}`: edit title/details
- [x] `POST /api/cards/{id}/move`: move to a column at a position (reorders positions in both columns)
- [x] `DELETE /api/cards/{id}`
- [x] All routes require a session and only touch the signed-in user's board
- [x] Pydantic models for request bodies; every mutation returns the full updated board

Tests (pytest, using a temporary DB file per test):
- DB is created and seeded when missing; not reseeded when present
- Each route: success path and 401 without session
- Move within a column and across columns produces correct ordering
- Accessing another user's card or column returns 404

Success criteria:
- All backend tests pass
- Data persists across container restarts (volume)

## Part 7: Frontend + Backend

- [x] `frontend/src/lib/api.ts`: small typed fetch wrapper for the board routes
- [x] Board loads from `GET /api/board` instead of `initialData`
- [x] Each action (rename, add, edit, delete, move) calls the API, then updates local state from the response
- [x] Column rename saves on blur/Enter, not every keystroke
- [x] Simple loading and error states
- [x] Fix: SQLite connections opened with `check_same_thread=False` (FastAPI may run the DB dependency and the route on different threads; found by e2e under concurrency)
- [x] Playwright e2e uses a fresh temporary database per run (done early in Part 6)

Tests:
- Vitest: board components with API mocked; each action calls the right endpoint
- Playwright (built export on the real backend): every action persists after page reload; drag and drop across columns persists; logout/login shows the same board

Success criteria:
- The board is fully persistent; all tests pass

## Part 8: AI connectivity

- [x] User provides `ANTHROPIC_API_KEY` in `.env` at project root
- [x] Anthropic account has API credit
- [x] Add `anthropic` dependency; `backend/app/ai.py` creates the client and calls model `claude-haiku-5-5`
- [x] Live check: answer "4", 23 input / 3 output tokens, about $0.000004 per call
- [x] Temporary `POST /api/ai/test` route that asks "What is 2+2?" and returns the answer

Tests:
- pytest unit test with the client mocked
- pytest integration test (skipped when the key is absent) that calls the Anthropic API and asserts the answer contains "4"

Success criteria:
- Integration test passes with a real key; manual call to the route returns 4

## Part 9: AI with board context and Structured Outputs

- [x] Define Pydantic response model: `{ message, board | null }`, where the board is nested (columns containing their cards in order; new cards have id null)
- [x] `POST /api/chat`: accepts `{ message, history }`; builds a system prompt describing the app and the rules for editing the board, includes the current board JSON, history, and the user message
- [x] Call the model with Structured Outputs (`messages.parse` with the Pydantic model) and parse into the response model
- [x] If `board` is returned, validate it (same columns, known and unique card ids, non-empty titles) and save it in one transaction; invalid boards or unusable replies return 502 and nothing is written
- [x] Return `{ message, boardUpdated: bool }` (camelCase to match the rest of the API)
- [x] Remove the `/api/ai/test` route
- [x] Live check: 4-step chat (add 3 cards, move to top of another column, edit title and details, delete plus a question) all applied correctly; 4 calls cost $0.00184

Tests:
- pytest with the AI mocked: reply-only response leaves the board unchanged; board update is saved; invalid board is rejected and the board is unchanged; history is passed through
- pytest integration (skipped without key): "Add a card called Test to Backlog" results in that card in the DB

Success criteria:
- AI can create, edit, and move one or more cards via chat; all tests pass

## Part 10: AI chat sidebar

- [x] Collapsible sidebar on the board page using the project color scheme
- [x] Message list (user and assistant), input box, purple send button, pending indicator
- [x] Conversation history kept in frontend state and sent with each message (survives closing the panel)
- [x] When `boardUpdated` is true, refetch the board so the UI updates automatically
- [x] Error message shown in the chat if the call fails
- [x] Columns keep a 220px minimum width; the board scrolls sideways when the open sidebar leaves too little room
- [x] Manual check with the real model in the container: one message moved a card and added another; the board updated without a reload

Tests:
- Vitest with API mocked: send message shows reply; `board_updated` triggers board refetch; error state
- Playwright with the chat route mocked: message round trip and board refresh
- Manual check with the real model: ask the AI to add and move cards and see the board update

Success criteria:
- Full chat works in the container and AI board changes appear without a page reload; all tests pass
