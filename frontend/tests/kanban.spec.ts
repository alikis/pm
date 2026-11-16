import { expect, test } from "@playwright/test";
import { addCard, cardIn, column, dragCardTo, signIn, uniqueTitle } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
});

test("loads the board from the backend", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Kanban Studio" })).toBeVisible();
  await expect(column(page, "col-1").getByLabel("Column title")).toHaveValue(/.+/);
});

test("added card persists after reload", async ({ page }) => {
  const title = uniqueTitle("Added");
  await addCard(page, "col-1", title);
  await page.reload();
  await expect(cardIn(page, "col-1", title)).toBeVisible();
  await expect(cardIn(page, "col-1", title)).toContainText("Created by e2e.");
});

test("edited card persists after reload", async ({ page }) => {
  const title = uniqueTitle("Before edit");
  const edited = uniqueTitle("After edit");
  await addCard(page, "col-2", title);
  // Pin the card by id: in edit mode its title is an input value, not text.
  const card = page.getByTestId(
    (await cardIn(page, "col-2", title).getAttribute("data-testid"))!
  );
  await card.getByRole("button", { name: /^edit/i }).click();
  await card.getByLabel("Card title").fill(edited);
  await card.getByLabel("Card details").fill("Edited details.");
  await card.getByRole("button", { name: /save/i }).click();
  await expect(cardIn(page, "col-2", edited)).toBeVisible();

  await page.reload();
  await expect(cardIn(page, "col-2", edited)).toContainText("Edited details.");
  await expect(cardIn(page, "col-2", title)).toHaveCount(0);
});

test("deleted card stays deleted after reload", async ({ page }) => {
  const title = uniqueTitle("Delete me");
  await addCard(page, "col-3", title);
  await cardIn(page, "col-3", title).getByRole("button", { name: /^delete/i }).click();
  await expect(cardIn(page, "col-3", title)).toHaveCount(0);
  await page.reload();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
  await expect(cardIn(page, "col-3", title)).toHaveCount(0);
});

test("renamed column persists after reload", async ({ page }) => {
  const name = uniqueTitle("Stage");
  const input = column(page, "col-4").getByLabel("Column title");
  await input.fill(name);
  await input.press("Enter");
  await expect(input).toHaveValue(name);
  await page.reload();
  await expect(column(page, "col-4").getByLabel("Column title")).toHaveValue(name);
});

test("dragged card persists in its new column after reload", async ({ page }) => {
  const title = uniqueTitle("Drag me");
  await addCard(page, "col-1", title);
  await dragCardTo(page, title, "col-1", "col-5");
  await expect(cardIn(page, "col-5", title)).toBeVisible();
  await expect(cardIn(page, "col-1", title)).toHaveCount(0);

  await page.reload();
  await expect(cardIn(page, "col-5", title)).toBeVisible();
  await expect(cardIn(page, "col-1", title)).toHaveCount(0);
});

test("board is the same after logging out and back in", async ({ page }) => {
  const title = uniqueTitle("Survives logout");
  await addCard(page, "col-2", title);
  await page.getByRole("button", { name: /log out/i }).click();
  await signIn(page);
  await expect(cardIn(page, "col-2", title)).toBeVisible();
});
