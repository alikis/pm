import { expect, type Page } from "@playwright/test";

export const signIn = async (page: Page, username = "user", password = "password") => {
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
};

// Tests share one database, so each uses its own uniquely named cards.
export const uniqueTitle = (label: string) =>
  `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

export const column = (page: Page, id: string) => page.getByTestId(`column-${id}`);

export const cardIn = (page: Page, columnId: string, title: string) =>
  column(page, columnId).locator('[data-testid^="card-"]').filter({ hasText: title });

export const addCard = async (page: Page, columnId: string, title: string) => {
  const col = column(page, columnId);
  await col.getByRole("button", { name: /add a card/i }).click();
  await col.getByPlaceholder("Card title").fill(title);
  await col.getByPlaceholder("Details").fill("Created by e2e.");
  await col.getByRole("button", { name: /add card/i }).click();
  await expect(cardIn(page, columnId, title)).toBeVisible();
};

// Drag a card horizontally into another column. Columns share a grid row,
// so the card's own height is always inside the target column.
export const dragCardTo = async (page: Page, title: string, fromColumn: string, toColumn: string) => {
  const card = cardIn(page, fromColumn, title);
  await card.scrollIntoViewIfNeeded();
  const cardBox = (await card.boundingBox())!;
  const targetBox = (await column(page, toColumn).boundingBox())!;
  const y = cardBox.y + cardBox.height / 2;
  await page.mouse.move(cardBox.x + cardBox.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(targetBox.x + targetBox.width / 2, y, { steps: 12 });
  await page.mouse.up();
};
