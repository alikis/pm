import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChatSidebar } from "@/components/ChatSidebar";
import * as api from "@/lib/api";

vi.mock("@/lib/api");
const mocked = vi.mocked(api);

const renderSidebar = (onBoardUpdated = vi.fn(), onClose = vi.fn()) => {
  render(<ChatSidebar onClose={onClose} onBoardUpdated={onBoardUpdated} />);
  return { onBoardUpdated, onClose };
};

const type = (text: string) => userEvent.type(screen.getByLabelText("Message"), text);

beforeEach(() => {
  vi.resetAllMocks();
});

describe("ChatSidebar", () => {
  it("sends a message and shows the reply", async () => {
    mocked.sendChat.mockResolvedValue({ message: "You have 8 cards.", boardUpdated: false });
    const { onBoardUpdated } = renderSidebar();
    await type("How many cards?");
    await userEvent.click(screen.getByRole("button", { name: /send/i }));

    expect(await screen.findByText("You have 8 cards.")).toBeInTheDocument();
    expect(screen.getByTestId("chat-user")).toHaveTextContent("How many cards?");
    expect(mocked.sendChat).toHaveBeenCalledExactlyOnceWith("How many cards?", []);
    expect(onBoardUpdated).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Message")).toHaveValue("");
  });

  it("sends on Enter, and Shift+Enter adds a new line", async () => {
    mocked.sendChat.mockResolvedValue({ message: "ok", boardUpdated: false });
    renderSidebar();
    await type("line one{Shift>}{Enter}{/Shift}line two");
    expect(mocked.sendChat).not.toHaveBeenCalled();
    await type("{Enter}");
    expect(mocked.sendChat).toHaveBeenCalledExactlyOnceWith("line one\nline two", []);
  });

  it("sends the earlier conversation as history", async () => {
    mocked.sendChat
      .mockResolvedValueOnce({ message: "First reply", boardUpdated: false })
      .mockResolvedValueOnce({ message: "Second reply", boardUpdated: false });
    renderSidebar();
    await type("First{Enter}");
    await screen.findByText("First reply");
    await type("Second{Enter}");
    await screen.findByText("Second reply");

    expect(mocked.sendChat).toHaveBeenLastCalledWith("Second", [
      { role: "user", content: "First" },
      { role: "assistant", content: "First reply" },
    ]);
  });

  it("calls onBoardUpdated when the AI changed the board", async () => {
    mocked.sendChat.mockResolvedValue({ message: "Added it.", boardUpdated: true });
    const { onBoardUpdated } = renderSidebar();
    await type("Add a card{Enter}");
    await screen.findByText("Added it.");
    expect(onBoardUpdated).toHaveBeenCalledOnce();
  });

  it("shows a thinking indicator and disables send while waiting", async () => {
    let resolve!: (value: api.ChatReply) => void;
    mocked.sendChat.mockReturnValue(new Promise((r) => (resolve = r)));
    renderSidebar();
    await type("Hello{Enter}");

    expect(screen.getByRole("status")).toHaveTextContent(/thinking/i);
    await type("More");
    expect(screen.getByRole("button", { name: /send/i })).toBeDisabled();

    resolve({ message: "Hi!", boardUpdated: false });
    expect(await screen.findByText("Hi!")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows an error and restores the message when the request fails", async () => {
    mocked.sendChat.mockRejectedValue(new Error("boom"));
    const { onBoardUpdated } = renderSidebar();
    await type("Hello{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not respond/i);
    expect(screen.queryByTestId("chat-user")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Message")).toHaveValue("Hello");
    expect(onBoardUpdated).not.toHaveBeenCalled();
  });

  it("does not send an empty message", async () => {
    renderSidebar();
    await type("   {Enter}");
    expect(mocked.sendChat).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /send/i })).toBeDisabled();
  });

  it("calls onClose from the close button", async () => {
    const { onClose } = renderSidebar();
    await userEvent.click(screen.getByRole("button", { name: /close assistant/i }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
