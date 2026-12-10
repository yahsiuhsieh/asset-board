import { expect, test as base, type BrowserContext } from "@playwright/test";
import { testPassword, workflowOrigin } from "./local-environment";

type Session = Awaited<ReturnType<BrowserContext["storageState"]>>;

export const test = base.extend<Record<never, never>, { session: Session }>({
  session: [async ({ browser }, provide, worker) => {
    const baseURL = worker.project.use.baseURL!;
    if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(baseURL).hostname)) {
      throw new Error("Use a loopback address for the fixture login.");
    }
    const password = process.env.PLAYWRIGHT_BASE_URL && baseURL !== workflowOrigin
      ? process.env.ASSETBOARD_TEST_PASSWORD : testPassword;
    if (!password) throw new Error("Set ASSETBOARD_TEST_PASSWORD for the existing local fixture server.");
    const context = await browser.newContext({ baseURL });
    let session: Session;
    try {
      const page = await context.newPage();
      await page.goto("/login?next=%2Freal-estate");
      await expect(page).toHaveURL(/\/login\?/);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(page).toHaveURL(new URL("/real-estate", baseURL).href);
      session = await context.storageState();
    } finally {
      await context.close();
    }
    await provide(session);
  }, { scope: "worker" }],
  storageState: async ({ session }, provide) => { await provide(session); }
});
