# Frontend

Next.js 16 (App Router) + React 19 + Tailwind CSS 4 Kanban demo. Built as a static export (`output: "export"` in `next.config.ts`, output in `out/`) and served by the FastAPI backend in Docker. All state is currently in memory and resets on reload.

## Structure

- `src/app/layout.tsx` - root layout; loads Space Grotesk (display) and Manrope (body) via `next/font/google`
- `src/app/page.tsx` - auth gate: checks `/api/auth/me` on load, shows `LoginForm` when signed out and `KanbanBoard` when signed in
- `src/lib/auth.ts` - `fetchCurrentUser`, `login`, `logout` wrappers around `/api/auth/*`
- `src/components/LoginForm.tsx` - username/password form; shows an error on invalid credentials
- `src/app/globals.css` - Tailwind import and color scheme CSS variables (`--accent-yellow`, `--primary-blue`, `--secondary-purple`, `--navy-dark`, `--gray-text`, plus surface/stroke/shadow)
- `src/lib/kanban.ts` - types (`Card`, `Column`, `BoardData`), hardcoded `initialData` (5 columns, 8 cards), pure `moveCard` reorder logic, `createId`
- `src/components/KanbanBoard.tsx` - client component holding board state, with a Log out button (`onLogout` prop); handles drag and drop (dnd-kit `DndContext`, `DragOverlay`), column rename, add, edit, and delete card
- `src/components/KanbanColumn.tsx` - droppable column; title is an inline input (renames on every keystroke); lists sortable cards and `NewCardForm`
- `src/components/KanbanCard.tsx` - sortable card with title, details, Edit and Remove buttons; Edit swaps in an inline form (drag handlers are detached while editing)
- `src/components/KanbanCardPreview.tsx` - card rendering used in the drag overlay
- `src/components/NewCardForm.tsx` - toggleable form to add a card (title required)

## Data shape

`BoardData = { columns: Column[]; cards: Record<string, Card> }`. Columns hold ordered `cardIds`; cards are looked up by id.

## Gaps vs requirements

- Board data is not persisted (no board API calls yet)

## Testing

- Unit: Vitest + Testing Library + jsdom (`npm run test:unit`); tests in `src/**/*.test.ts(x)`
- E2E: Playwright (`npm run test:e2e`); tests in `tests/`. Builds the static export and serves it from the real backend (`uv run uvicorn` in `../backend`) on port 8100 with a fresh temp database per run. `tests/helpers.ts` has a `signIn` helper
