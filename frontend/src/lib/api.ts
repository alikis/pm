import type { BoardData } from "@/lib/kanban";

export type ChatTurn = { role: "user" | "assistant"; content: string };
export type ChatReply = { message: string; boardUpdated: boolean };

const request = async <T = BoardData>(
  url: string,
  method = "GET",
  body?: unknown
): Promise<T> => {
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`${method} ${url} failed with ${response.status}`);
  }
  return response.json();
};

export const fetchBoard = () => request("/api/board");

export const renameColumn = (columnId: string, title: string) =>
  request(`/api/columns/${columnId}`, "PUT", { title });

export const createCard = (columnId: string, title: string, details: string) =>
  request("/api/cards", "POST", { columnId, title, details });

export const updateCard = (cardId: string, title: string, details: string) =>
  request(`/api/cards/${cardId}`, "PUT", { title, details });

export const moveCardTo = (cardId: string, columnId: string, position: number) =>
  request(`/api/cards/${cardId}/move`, "POST", { columnId, position });

export const deleteCard = (cardId: string) =>
  request(`/api/cards/${cardId}`, "DELETE");

export const sendChat = (message: string, history: ChatTurn[]) =>
  request<ChatReply>("/api/chat", "POST", { message, history });
