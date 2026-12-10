import { defineConfig } from "@playwright/test";
import { isolatedEnvironment, storeOrigin, workflowOrigin } from "./tests/support/local-environment";

export default defineConfig({
  testDir: "./tests/workflow",
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 12_000 },
  use: { baseURL: workflowOrigin, screenshot: "only-on-failure", trace: "retain-on-failure" },
  webServer: [
    { command: "node tests/support/workflow-store.mjs", url: storeOrigin + "/health", reuseExistingServer: false },
    {
      command: "npm run dev -- --hostname 127.0.0.1 --port 3102",
      url: workflowOrigin + "/login", reuseExistingServer: false, timeout: 120_000,
      env: { ...isolatedEnvironment, NEXT_PUBLIC_SUPABASE_URL: storeOrigin, ASSETBOARD_APP_URL: workflowOrigin,
        ASSETBOARD_E2E_FIXTURES: "0", ASSETBOARD_WORKFLOW_TEST: "1" }
    }
  ]
});
