import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test("unauthenticated visit shows the login form", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(0);
});

test("invalid credentials show an error", async ({ page }) => {
  await page.goto("/");
  await signIn(page, "user", "wrong");
  await expect(
    page.getByRole("alert").filter({ hasText: /invalid username or password/i })
  ).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(0);
});

test("valid credentials show the board and session survives reload", async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
  await page.reload();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
});

test("log out returns to the login form and stays signed out", async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  await page.getByRole("button", { name: /log out/i }).click();
  await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible();
});
