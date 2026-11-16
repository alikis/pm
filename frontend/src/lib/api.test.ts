import {
  createCard,
  deleteCard,
  fetchBoard,
  moveCardTo,
  renameColumn,
  sendChat,
  updateCard,
} from "@/lib/api";
import { makeBoard } from "@/test/fixtures";

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn(() =>
    Promise.resolve(new Response(JSON.stringify(makeBoard()), { status: 200 }))
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const lastCall = () => {
  const [url, init] = fetchMock.mock.calls.at(-1)!;
  return {
    url,
    method: init.method,
    body: init.body === undefined ? undefined : JSON.parse(init.body),
  };
};

describe("api", () => {
  it("fetchBoard GETs the board and returns it", async () => {
    expect(await fetchBoard()).toEqual(makeBoard());
    expect(lastCall()).toEqual({ url: "/api/board", method: "GET", body: undefined });
  });

  it("renameColumn PUTs the title", async () => {
    await renameColumn("col-1", "Ideas");
    expect(lastCall()).toEqual({
      url: "/api/columns/col-1", method: "PUT", body: { title: "Ideas" },
    });
  });

  it("createCard POSTs to /api/cards", async () => {
    await createCard("col-2", "Title", "Details");
    expect(lastCall()).toEqual({
      url: "/api/cards",
      method: "POST",
      body: { columnId: "col-2", title: "Title", details: "Details" },
    });
  });

  it("updateCard PUTs title and details", async () => {
    await updateCard("card-3", "Title", "Details");
    expect(lastCall()).toEqual({
      url: "/api/cards/card-3", method: "PUT", body: { title: "Title", details: "Details" },
    });
  });

  it("moveCardTo POSTs the target column and position", async () => {
    await moveCardTo("card-3", "col-4", 2);
    expect(lastCall()).toEqual({
      url: "/api/cards/card-3/move", method: "POST", body: { columnId: "col-4", position: 2 },
    });
  });

  it("deleteCard sends DELETE", async () => {
    await deleteCard("card-3");
    expect(lastCall()).toEqual({ url: "/api/cards/card-3", method: "DELETE", body: undefined });
  });

  it("sendChat POSTs the message and history and returns the reply", async () => {
    const reply = { message: "Done.", boardUpdated: true };
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(reply), { status: 200 }));
    const history = [{ role: "user" as const, content: "Hi" }];
    expect(await sendChat("Add a card", history)).toEqual(reply);
    expect(lastCall()).toEqual({
      url: "/api/chat", method: "POST", body: { message: "Add a card", history },
    });
  });

  it("throws on a non-OK response", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 401 }));
    await expect(fetchBoard()).rejects.toThrow(/401/);
  });
});
