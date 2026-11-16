# Frontend

Next.js 16 (App Router) + React 19 + Tailwind CSS 4 Kanban demo. Currently frontend-only: all state is in memory and resets on reload.

## Structure

- `src/app/layout.tsx` - root layout; loads Space Grotesk (display) and Manrope (body) via `next/font/google`
- `src/app/page.tsx` - renders `KanbanBoard`
- `src/app/globals.css` - Tailwind import and color scheme CSS variables (`--accent-yellow`, `--primary-blue`, `--secondary-purple`, `--navy-dark`, `--gray-text`, plus surface/stroke/shadow)
- `src/lib/kanban.ts` - types (`Card`, `Column`, `BoardData`), hardcoded `initialData` (5 columns, 8 cards), pure `moveCard` reorder logic, `createId`
- `src/components/KanbanBoard.tsx` - client component holding board state; handles drag and drop (dnd-kit `DndContext`, `DragOverlay`), column rename, add card, delete card
- `src/components/KanbanColumn.tsx` - droppable column; title is an inline input (renames on every keystroke); lists sortable cards and `NewCardForm`
- `src/components/KanbanCard.tsx` - sortable card with title, details, and Remove button
- `src/components/KanbanCardPreview.tsx` - card rendering used in the drag overlay
- `src/components/NewCardForm.tsx` - toggleable form to add a card (title required)

## Data shape

`BoardData = { columns: Column[]; cards: Record<string, Card> }`. Columns hold ordered `cardIds`; cards are looked up by id.

## Gaps vs requirements

- Cards cannot be edited (only added and removed)
- No persistence, no auth, no backend calls
- `next.config.ts` is not configured for static export

## Testing

- Unit: Vitest + Testing Library + jsdom (`npm run test:unit`); tests in `src/**/*.test.ts(x)`
- E2E: Playwright (`npm run test:e2e`); tests in `tests/`, currently starts `next dev` on port 3000
