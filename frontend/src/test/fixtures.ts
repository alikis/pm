import type { BoardData } from "@/lib/kanban";

export const makeBoard = (): BoardData => ({
  columns: [
    { id: "col-1", title: "Backlog", cardIds: ["card-1", "card-2"] },
    { id: "col-2", title: "Discovery", cardIds: ["card-3"] },
    { id: "col-3", title: "In Progress", cardIds: [] },
    { id: "col-4", title: "Review", cardIds: [] },
    { id: "col-5", title: "Done", cardIds: [] },
  ],
  cards: {
    "card-1": { id: "card-1", title: "Align roadmap themes", details: "Draft themes." },
    "card-2": { id: "card-2", title: "Gather customer signals", details: "Review tags." },
    "card-3": { id: "card-3", title: "Prototype analytics view", details: "Sketch." },
  },
});
