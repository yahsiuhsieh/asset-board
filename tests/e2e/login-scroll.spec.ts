import { expect, test } from "@playwright/test";
import { testPassword } from "../support/local-environment";

test("successful sign-in opens the overview at the top", async ({ page, baseURL }) => {
  if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(baseURL!).hostname)) {
    throw new Error("Use a loopback address for the fixture login.");
  }
  const password = process.env.PLAYWRIGHT_BASE_URL ? process.env.ASSETBOARD_TEST_PASSWORD : testPassword;
  if (!password) throw new Error("Set ASSETBOARD_TEST_PASSWORD for the local fixture server.");

  await page.goto("/");
  await expect(page).toHaveURL(/\/login\?/);
  const field = page.getByLabel("Password", { exact: true });
  await field.fill(password);

  // Simulate the scroll offset that can remain after entering a password on a phone.
  await page.addStyleTag({ content: "main:has(#login-title) { min-height: 140vh }" });
  await page.evaluate(() => window.scrollTo(0, 48));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(48);
  await field.press("Enter");

  await expect(page).toHaveURL(new URL("/", baseURL!).href);
  await expect(page.getByRole("heading", { name: "Household overview" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.getByRole("banner")).toBeInViewport({ ratio: 1 });
});
