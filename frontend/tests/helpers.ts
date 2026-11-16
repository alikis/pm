import type { Page } from "@playwright/test";

export const signIn = async (page: Page, username = "user", password = "password") => {
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
};
