import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import clsx from "clsx";
import { sendChat, type ChatTurn } from "@/lib/api";

type ChatSidebarProps = {
  onClose: () => void;
  onBoardUpdated: () => void;
};

export const ChatSidebar = ({ onClose, onBoardUpdated }: ChatSidebarProps) => {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = listRef.current!;
    list.scrollTop = list.scrollHeight;
  }, [turns, pending]);

  const send = async () => {
    const message = input.trim();
    if (!message || pending) {
      return;
    }
    const history = turns;
    setTurns([...history, { role: "user", content: message }]);
    setInput("");
    setError(null);
    setPending(true);
    try {
      const reply = await sendChat(message, history);
      setTurns([
        ...history,
        { role: "user", content: message },
        { role: "assistant", content: reply.message },
      ]);
      if (reply.boardUpdated) {
        onBoardUpdated();
      }
    } catch {
      // Drop the unanswered message and give the text back so it can be resent.
      setTurns(history);
      setInput(message);
      setError("The assistant could not respond. Please try again.");
    } finally {
      setPending(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    send();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      send();
    }
  };

  return (
    <aside
      aria-label="AI assistant"
      className="fixed inset-y-0 right-0 z-30 flex w-full max-w-[400px] flex-col border-l border-[var(--stroke)] bg-white shadow-[var(--shadow)]"
    >
      <header className="flex items-start justify-between gap-4 border-b border-[var(--stroke)] px-6 py-5">
        <div>
          <div className="h-1.5 w-10 rounded-full bg-[var(--accent-yellow)]" />
          <h2 className="mt-3 font-display text-xl font-semibold text-[var(--navy-dark)]">
            AI Assistant
          </h2>
          <p className="mt-1 text-xs text-[var(--gray-text)]">
            Ask about your board, or ask me to add, edit, or move cards.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close assistant"
          className="rounded-full border border-[var(--stroke)] px-3 py-1 text-xs font-semibold text-[var(--gray-text)] transition hover:text-[var(--navy-dark)]"
        >
          Close
        </button>
      </header>

      <div ref={listRef} className="flex flex-1 flex-col gap-3 overflow-y-auto px-6 py-5">
        {turns.length === 0 && !pending && (
          <p className="mt-6 text-center text-sm leading-6 text-[var(--gray-text)]">
            Try &ldquo;Add a card called Launch plan to Backlog&rdquo; or &ldquo;What is in
            progress?&rdquo;
          </p>
        )}
        {turns.map((turn, index) => (
          <div
            key={index}
            data-testid={`chat-${turn.role}`}
            className={clsx(
              "max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6",
              turn.role === "user"
                ? "self-end rounded-br-md bg-[var(--secondary-purple)] text-white"
                : "self-start rounded-bl-md bg-[var(--surface)] text-[var(--navy-dark)]"
            )}
          >
            {turn.content}
          </div>
        ))}
        {pending && (
          <div
            role="status"
            className="flex items-center gap-1.5 self-start rounded-2xl rounded-bl-md bg-[var(--surface)] px-4 py-4"
          >
            <span className="sr-only">Assistant is thinking</span>
            {[0, 150, 300].map((delay) => (
              <span
                key={delay}
                className="h-2 w-2 animate-bounce rounded-full bg-[var(--primary-blue)]"
                style={{ animationDelay: `${delay}ms` }}
              />
            ))}
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="border-t border-[var(--stroke)] px-6 py-4">
        {error && (
          <p role="alert" className="mb-3 text-sm font-medium text-[var(--secondary-purple)]">
            {error}
          </p>
        )}
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Message the assistant..."
            aria-label="Message"
            rows={2}
            className="flex-1 resize-none rounded-xl border border-[var(--stroke)] px-3 py-2 text-sm text-[var(--navy-dark)] outline-none transition focus:border-[var(--primary-blue)]"
          />
          <button
            type="submit"
            disabled={pending || !input.trim()}
            className="rounded-full bg-[var(--secondary-purple)] px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-white transition hover:brightness-110 disabled:opacity-40"
          >
            Send
          </button>
        </div>
      </form>
    </aside>
  );
};
