import { cardPosition, moveCard, type Column } from "@/lib/kanban";

describe("cardPosition", () => {
  const columns: Column[] = [
    { id: "col-a", title: "A", cardIds: ["card-1", "card-2"] },
    { id: "col-b", title: "B", cardIds: ["card-3"] },
  ];

  it("returns the column and index of a card", () => {
    expect(cardPosition(columns, "card-2")).toEqual({ columnId: "col-a", position: 1 });
    expect(cardPosition(columns, "card-3")).toEqual({ columnId: "col-b", position: 0 });
  });

  it("reflects the result of moveCard", () => {
    const moved = moveCard(columns, "card-1", "card-3");
    expect(cardPosition(moved, "card-1")).toEqual({ columnId: "col-b", position: 0 });
  });
});

describe("moveCard", () => {
  const baseColumns: Column[] = [
    { id: "col-a", title: "A", cardIds: ["card-1", "card-2"] },
    { id: "col-b", title: "B", cardIds: ["card-3"] },
  ];

  it("reorders cards in the same column", () => {
    const result = moveCard(baseColumns, "card-2", "card-1");
    expect(result[0].cardIds).toEqual(["card-2", "card-1"]);
  });

  it("moves cards to another column", () => {
    const result = moveCard(baseColumns, "card-2", "card-3");
    expect(result[0].cardIds).toEqual(["card-1"]);
    expect(result[1].cardIds).toEqual(["card-2", "card-3"]);
  });

  it("drops cards to the end of a column", () => {
    const result = moveCard(baseColumns, "card-1", "col-b");
    expect(result[0].cardIds).toEqual(["card-2"]);
    expect(result[1].cardIds).toEqual(["card-3", "card-1"]);
  });
});
