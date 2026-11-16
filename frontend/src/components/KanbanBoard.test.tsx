import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanBoard } from "@/components/KanbanBoard";
import * as api from "@/lib/api";
import type { BoardData } from "@/lib/kanban";
import { makeBoard } from "@/test/fixtures";

vi.mock("@/lib/api");
const mocked = vi.mocked(api);

const renderBoard = async (onLogout = () => {}) => {
  render(<KanbanBoard onLogout={onLogout} />);
  return screen.findByTestId("column-col-1");
};

// Build the board the server would return after a change.
const withChange = (change: (board: BoardData) => void) => {
  const board = makeBoard();
  change(board);
  return board;
};

beforeEach(() => {
  vi.resetAllMocks();
  mocked.fetchBoard.mockResolvedValue(makeBoard());
});

describe("KanbanBoard", () => {
  it("shows a loading state, then the board from the API", async () => {
    render(<KanbanBoard onLogout={() => {}} />);
    expect(screen.getByText(/loading board/i)).toBeInTheDocument();
    expect(await screen.findAllByTestId(/^column-/)).toHaveLength(5);
    expect(screen.getByText("Align roadmap themes")).toBeInTheDocument();
    expect(mocked.fetchBoard).toHaveBeenCalledOnce();
  });

  it("shows an error when the board cannot be loaded", async () => {
    mocked.fetchBoard.mockRejectedValue(new Error("boom"));
    render(<KanbanBoard onLogout={() => {}} />);
    expect(await screen.findByText(/could not load the board/i)).toBeInTheDocument();
  });

  it("calls onLogout from the log out button", async () => {
    const onLogout = vi.fn();
    await renderBoard(onLogout);
    await userEvent.click(screen.getByRole("button", { name: /log out/i }));
    expect(onLogout).toHaveBeenCalledOnce();
  });

  it("renames a column on Enter", async () => {
    mocked.renameColumn.mockResolvedValue(
      withChange((b) => (b.columns[0].title = "Ideas"))
    );
    const column = await renderBoard();
    const input = within(column).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "Ideas{Enter}");

    expect(mocked.renameColumn).toHaveBeenCalledExactlyOnceWith("col-1", "Ideas");
    expect(within(column).getByLabelText("Column title")).toHaveValue("Ideas");
  });

  it("renames a column on blur, not on every keystroke", async () => {
    mocked.renameColumn.mockResolvedValue(
      withChange((b) => (b.columns[0].title = "Ideas"))
    );
    const column = await renderBoard();
    const input = within(column).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "Ideas");
    expect(mocked.renameColumn).not.toHaveBeenCalled();

    await userEvent.click(document.body);
    expect(mocked.renameColumn).toHaveBeenCalledExactlyOnceWith("col-1", "Ideas");
  });

  it("does not save an unchanged or empty column title", async () => {
    const column = await renderBoard();
    const input = within(column).getByLabelText("Column title");
    await userEvent.click(input);
    await userEvent.click(document.body);
    await userEvent.clear(input);
    await userEvent.click(document.body);

    expect(mocked.renameColumn).not.toHaveBeenCalled();
    expect(input).toHaveValue("Backlog");
  });

  it("reverts a column title on Escape", async () => {
    const column = await renderBoard();
    const input = within(column).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "Draft{Escape}");

    expect(mocked.renameColumn).not.toHaveBeenCalled();
    expect(input).toHaveValue("Backlog");
  });

  it("adds a card", async () => {
    mocked.createCard.mockResolvedValue(
      withChange((b) => {
        b.cards["card-9"] = { id: "card-9", title: "New card", details: "Notes" };
        b.columns[0].cardIds.push("card-9");
      })
    );
    const column = await renderBoard();
    await userEvent.click(within(column).getByRole("button", { name: /add a card/i }));
    await userEvent.type(within(column).getByPlaceholderText(/card title/i), "New card");
    await userEvent.type(within(column).getByPlaceholderText(/details/i), "Notes");
    await userEvent.click(within(column).getByRole("button", { name: /add card/i }));

    expect(mocked.createCard).toHaveBeenCalledExactlyOnceWith("col-1", "New card", "Notes");
    expect(await within(column).findByText("New card")).toBeInTheDocument();
  });

  it("deletes a card", async () => {
    mocked.deleteCard.mockResolvedValue(
      withChange((b) => {
        delete b.cards["card-1"];
        b.columns[0].cardIds = ["card-2"];
      })
    );
    const column = await renderBoard();
    await userEvent.click(
      within(column).getByRole("button", { name: /delete align roadmap themes/i })
    );

    expect(mocked.deleteCard).toHaveBeenCalledExactlyOnceWith("card-1");
    expect(within(column).queryByText("Align roadmap themes")).not.toBeInTheDocument();
  });

  it("edits a card", async () => {
    mocked.updateCard.mockResolvedValue(
      withChange((b) => {
        b.cards["card-1"] = { id: "card-1", title: "Updated title", details: "Updated details" };
      })
    );
    await renderBoard();
    const card = screen.getByTestId("card-card-1");
    await userEvent.click(
      within(card).getByRole("button", { name: /edit align roadmap themes/i })
    );
    const titleInput = within(card).getByLabelText("Card title");
    expect(titleInput).toHaveValue("Align roadmap themes");
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "Updated title");
    const detailsInput = within(card).getByLabelText("Card details");
    await userEvent.clear(detailsInput);
    await userEvent.type(detailsInput, "Updated details");
    await userEvent.click(within(card).getByRole("button", { name: /save/i }));

    expect(mocked.updateCard).toHaveBeenCalledExactlyOnceWith(
      "card-1", "Updated title", "Updated details"
    );
    expect(await within(card).findByText("Updated title")).toBeInTheDocument();
    expect(within(card).getByText("Updated details")).toBeInTheDocument();
  });

  it("cancels editing without saving", async () => {
    await renderBoard();
    const card = screen.getByTestId("card-card-1");
    await userEvent.click(
      within(card).getByRole("button", { name: /edit align roadmap themes/i })
    );
    const titleInput = within(card).getByLabelText("Card title");
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "Discarded");
    await userEvent.click(within(card).getByRole("button", { name: /cancel/i }));

    expect(mocked.updateCard).not.toHaveBeenCalled();
    expect(within(card).getByText("Align roadmap themes")).toBeInTheDocument();
  });

  it("opens and closes the AI assistant, keeping the conversation", async () => {
    mocked.sendChat.mockResolvedValue({ message: "Hello there", boardUpdated: false });
    await renderBoard();
    const toggle = screen.getByRole("button", { name: /ai assistant/i });
    expect(screen.queryByRole("complementary", { name: /ai assistant/i })).not.toBeInTheDocument();

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await userEvent.type(screen.getByLabelText("Message"), "Hi{Enter}");
    await screen.findByText("Hello there");

    await userEvent.click(screen.getByRole("button", { name: /close assistant/i }));
    expect(screen.queryByRole("complementary", { name: /ai assistant/i })).not.toBeInTheDocument();
    await userEvent.click(toggle);
    expect(screen.getByText("Hello there")).toBeInTheDocument();
  });

  it("reloads the board when the AI updates it", async () => {
    mocked.sendChat.mockResolvedValue({ message: "Added it.", boardUpdated: true });
    await renderBoard();
    mocked.fetchBoard.mockResolvedValue(
      withChange((b) => {
        b.cards["card-9"] = { id: "card-9", title: "From the AI", details: "" };
        b.columns[3].cardIds.push("card-9");
      })
    );
    await userEvent.click(screen.getByRole("button", { name: /ai assistant/i }));
    await userEvent.type(screen.getByLabelText("Message"), "Add a card{Enter}");

    expect(await within(screen.getByTestId("column-col-4")).findByText("From the AI")).toBeInTheDocument();
    expect(mocked.fetchBoard).toHaveBeenCalledTimes(2);
  });

  it("shows an error and reloads the saved board when a save fails", async () => {
    mocked.deleteCard.mockRejectedValue(new Error("boom"));
    const column = await renderBoard();
    await userEvent.click(
      within(column).getByRole("button", { name: /delete align roadmap themes/i })
    );

    expect(await screen.findByText(/could not save your change/i)).toBeInTheDocument();
    expect(mocked.fetchBoard).toHaveBeenCalledTimes(2);
    expect(within(column).getByText("Align roadmap themes")).toBeInTheDocument();
  });
});
