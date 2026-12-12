# Code Review

The codebase is clean and well-structured for its scope. The backend is consistent in its patterns (every mutation returns the full board, one connection per request, parameterised queries throughout), and the frontend is straightforward React without unnecessary abstraction. Test coverage is solid: unit, integration, and e2e layers all exist and test meaningful behaviour. The issues below are mostly edge-cases or minor improvements rather than fundamental design problems.

## Issues

---

### ~~[Severity: Major] Race condition in `get_board_id` on first concurrent requests~~ ✓ Fixed

**File:** `backend/app/db.py:87`  
**Problem:** Two simultaneous requests for a user who has no board yet will both reach the `SELECT id FROM boards` query, both find nothing, and then both attempt `INSERT INTO boards`. The second insert fails with `sqlite3.IntegrityError` (UNIQUE on `user_id`) and the request returns 500. This only affects the very first visit but is a real crash path, and the concurrent-request test only exercises a user whose board already exists.  
**Fix applied:** `INSERT OR IGNORE INTO boards` followed by `SELECT`, using `rowcount == 1` to decide whether to seed — mirrors the existing user upsert pattern.

---

### ~~[Severity: Minor] `SESSION_SECRET` defaults to a known, predictable value~~ ✓ Fixed

**File:** `backend/app/main.py:27`  
**Problem:** `os.environ.get("SESSION_SECRET", "dev-secret")` falls back silently. Anyone who knows the default string can forge a valid session cookie, since `itsdangerous` only requires the secret to match. There is no warning if the env var is absent.  
**Fix applied:** `main.py` now emits a `UserWarning` at startup when `SESSION_SECRET` is not set.

---

### ~~[Severity: Minor] Anthropic client instantiated on every `/api/chat` request~~ ✓ Fixed

**File:** `backend/app/ai.py:65`  
**Problem:** `def client() -> Anthropic: return Anthropic()` creates a new SDK client (and a new underlying `httpx` session / connection pool) for every request. Under any real load this means no connection reuse and an extra TLS handshake per call.  
**Fix applied:** `client()` now caches a module-level `_client` and returns it on all subsequent calls. Tests reset `_client` via `monkeypatch.setattr(ai, "_client", None)` where needed.

---

### ~~[Severity: Minor] Card edit state silently conflicts with a concurrent AI board refresh~~ ✓ Fixed

**File:** `frontend/src/components/KanbanCard.tsx:13`  
**Problem:** When the user has a card open in edit mode and the AI simultaneously updates the board (`onBoardUpdated` triggers `reload()`), `KanbanBoard` calls `setBoard` with the new data. React re-renders `KanbanColumn` and `KanbanCard` with fresh props, but `KanbanCard`'s local `title` and `details` state is not reset because `startEditing` is not called again. If the user then submits, their edit silently overwrites whatever the AI changed.  
**Fix applied:** Added `useEffect(() => setIsEditing(false), [card.title, card.details])` — closes the edit form whenever the card's content changes from a board reload.

---

### ~~[Severity: Minor] No upper bound on chat message or history size~~ ✓ Fixed

**File:** `backend/app/ai.py:60`  
**Problem:** `ChatRequest` accepts an arbitrary `message` string and an unbounded `history` list. A large history (thousands of turns, or one very long message) will pass the full token count to the Anthropic API, inflating cost with no recourse.  
**Fix applied:** `message: str = Field(max_length=4000)` and `history: list[ChatTurn] = Field(default=[], max_length=100)` added to `ChatRequest`.

---

### [Severity: Nit] `load_board` groups cards with an O(columns × cards) filter

**File:** `backend/app/board.py:88`  
**Problem:** `[f"card-{c['id']}" for c in cards if c["column_id"] == col["id"]]` scans the full card list for every column. For 5 columns and 8 cards this is 40 comparisons — harmless now, but linear work per column.  
**Fix:** Build a grouping dict before the list comprehension:  
```python
from collections import defaultdict
by_column: dict[int, list] = defaultdict(list)
for c in cards:
    by_column[c["column_id"]].append(c)
```
Then replace the inner filter with `by_column[col["id"]]`.

---

### [Severity: Nit] `assert_positions_contiguous` duplicated across two test files

**File:** `backend/tests/test_board.py:17`, `backend/tests/test_ai.py:47`  
**Problem:** The helper is an exact copy in both files.  
**Fix:** Move it to `conftest.py` and import it, or add it as a fixture.

---

### [Severity: Nit] Live test assertion `"2" in message` is fragile

**File:** `backend/tests/test_ai.py:231`  
**Problem:** `assert "2" in response.json()["message"]` will pass if the response contains any "2" (e.g. "2 cards", "2024", "Done in 2 steps"). It also fails if the model writes "two".  
**Fix:** Relax it to just assert `response.status_code == 200` and `response.json()["boardUpdated"] is False`, which is what the test actually cares about. Or assert a minimum set of words: `any(w in msg.lower() for w in ["2", "two"])`.

---

### [Severity: Nit] FastAPI exposes `/docs` and `/redoc` without authentication

**File:** `backend/app/main.py`  
**Problem:** FastAPI automatically mounts Swagger UI and ReDoc. For a local single-user app this is benign, but the endpoints expose all route signatures and request/response schemas without requiring sign-in.  
**Fix:** Disable in production: `FastAPI(docs_url=None, redoc_url=None)`, or conditionally enable based on a `DEBUG` env var.

---

### [Severity: Nit] Non-null assertion on `listRef` in `ChatSidebar`

**File:** `frontend/src/components/ChatSidebar.tsx:18`  
**Problem:** `const list = listRef.current!` — the `!` asserts non-null but `listRef.current` is `null` before the first render. The `useEffect` only runs after mount, so the ref will always be set by then; but the assertion is easy to miss.  
**Fix:** Use an early return: `if (!listRef.current) return;`. It makes the assumption explicit without hiding it.

---

## Summary

| Severity | Total | Fixed | Remaining |
|----------|-------|-------|-----------|
| Critical | 0     | —     | 0         |
| Major    | 1     | 1     | 0         |
| Minor    | 4     | 4     | 0         |
| Nit      | 5     | 0     | 5         |

**Pattern worth noting:** The backend is tightly integrated — every mutation returns the full board, and the AI endpoint reuses `load_board` and `parse_id` from `board.py`. This keeps the surface small but means the AI path is coupled to the board module. No action needed for the MVP; just worth being aware of when the AI path grows.
