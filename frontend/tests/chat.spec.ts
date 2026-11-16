import { expect, test, type Page } from "@playwright/test";
import { cardIn, signIn, uniqueTitle } from "./helpers";

// /api/chat is intercepted in the browser so these tests never call the real AI.

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
});

const openAssistant = async (page: Page) => {
  await page.getByRole("button", { name: "AI Assistant" }).click();
  return page.getByRole("complementary", { name: "AI assistant" });
};

test("chat round trip shows the user message and the reply", async ({ page }) => {
  let sent: unknown;
  await page.route("**/api/chat", async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({ json: { message: "You have 8 cards.", boardUpdated: false } });
  });
  const sidebar = await openAssistant(page);
  await sidebar.getByLabel("Message").fill("How many cards?");
  await sidebar.getByRole("button", { name: "Send" }).click();

  await expect(sidebar.getByTestId("chat-user")).toHaveText("How many cards?");
  await expect(sidebar.getByTestId("chat-assistant")).toHaveText("You have 8 cards.");
  expect(sent).toEqual({ message: "How many cards?", history: [] });
});

test("board refreshes without a page reload when the AI updates it", async ({ page }) => {
  const title = uniqueTitle("From AI");
  await page.route("**/api/chat", async (route) => {
    // Stand in for the AI: make a real change on the server, then report it.
    await page.request.post("/api/cards", { data: { columnId: "col-3", title } });
    await route.fulfill({ json: { message: "Added it.", boardUpdated: true } });
  });
  await page.evaluate(() => ((window as unknown as { marker: number }).marker = 1));

  const sidebar = await openAssistant(page);
  await sidebar.getByLabel("Message").fill("Add a card to In Progress");
  await sidebar.getByLabel("Message").press("Enter");

  await expect(cardIn(page, "col-3", title)).toBeVisible();
  await expect(sidebar.getByTestId("chat-assistant")).toHaveText("Added it.");
  expect(await page.evaluate(() => (window as unknown as { marker: number }).marker)).toBe(1);
});

test("a failed chat request shows an error and keeps the message", async ({ page }) => {
  await page.route("**/api/chat", (route) => route.fulfill({ status: 502, json: {} }));
  const sidebar = await openAssistant(page);
  await sidebar.getByLabel("Message").fill("Hello");
  await sidebar.getByLabel("Message").press("Enter");

  await expect(sidebar.getByRole("alert")).toHaveText(/could not respond/i);
  await expect(sidebar.getByLabel("Message")).toHaveValue("Hello");
});
