# Frontend

Next.js 16 (App Router) + React 19 + Tailwind CSS 4 Kanban board. Built as a static export (`output: "export"` in `next.config.ts`, output in `out/`) and served by the FastAPI backend in Docker. The board is loaded from and saved to the backend API.

## Structure

- `src/app/layout.tsx` - root layout; loads Space Grotesk (display) and Manrope (body) via `next/font/google`
- `src/app/page.tsx` - auth gate: checks `/api/auth/me` on load, shows `LoginForm` when signed out and `KanbanBoard` when signed in
- `src/app/globals.css` - Tailwind import and color scheme CSS variables (`--accent-yellow`, `--primary-blue`, `--secondary-purple`, `--navy-dark`, `--gray-text`, plus surface/stroke/shadow)
- `src/lib/auth.ts` - `fetchCurrentUser`, `login`, `logout` wrappers around `/api/auth/*`
- `src/lib/api.ts` - board API wrappers (each returns the full saved `BoardData`) and `sendChat(message, history)` returning `{message, boardUpdated}`; all throw on a non-OK response
- `src/lib/kanban.ts` - types (`Card`, `Column`, `BoardData`), pure `moveCard` reorder logic, `cardPosition` (column and index of a card, used to persist a drag)
- `src/components/LoginForm.tsx` - username/password form; shows an error on invalid credentials
- `src/components/KanbanBoard.tsx` - loads the board, holds it in state, and replaces it with the server's response after each change. Drag and drop updates the UI immediately, then saves. On a failed save it shows an error and reloads the saved board. Has the AI Assistant toggle and Log out button (`onLogout` prop). Columns have a 220px minimum width, so the board scrolls sideways when the sidebar leaves too little room
- `src/components/ChatSidebar.tsx` - AI chat panel fixed on the right (400px; the board gets a matching right margin on large screens). Kept mounted while closed so the conversation survives. Sends the message plus prior turns as history; calls `onBoardUpdated` (the board's reload) when the AI changed the board. On failure it drops the unanswered message, restores the input, and shows an error
- `src/components/KanbanColumn.tsx` - droppable column; title is an uncontrolled input keyed on the saved title, saved on blur or Enter (Escape reverts); lists sortable cards and `NewCardForm`
- `src/components/KanbanCard.tsx` - sortable card with title, details, Edit and Remove buttons; Edit swaps in an inline form (drag handlers are detached while editing)
- `src/components/KanbanCardPreview.tsx` - card rendering used in the drag overlay
- `src/components/NewCardForm.tsx` - toggleable form to add a card (title required)

## Data shape

`BoardData = { columns: Column[]; cards: Record<string, Card> }`. Columns hold ordered `cardIds`; cards are looked up by id. Ids come from the backend as `col-<n>` / `card-<n>`.

## Testing

- Unit: Vitest + Testing Library + jsdom (`npm run test:unit`); tests in `src/**/*.test.ts(x)`. Board tests mock `@/lib/api`; `src/test/fixtures.ts` has a sample board
- E2E: Playwright (`npm run test:e2e`); tests in `tests/`. Builds the static export and serves it from the real backend (`uv run uvicorn` in `../backend`) on port 8100 with a fresh temp database per run. All tests share that database, so each test creates its own uniquely named cards (`tests/helpers.ts`). `tests/chat.spec.ts` intercepts `/api/chat` in the browser, so e2e never calls the real AI
