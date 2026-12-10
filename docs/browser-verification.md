# Browser verification

The automated checks use synthetic properties and bank records.

## Verify the monthly workflow

Run `npm run verify:workflow`. Playwright signs in through the site login form with a test password. It starts a local app on port 3102 and an in-memory test store on port 3103. Both ports must be free. The run uses the app’s server actions, review rules and CSV export. The test store supplies synthetic bank records and receives the ledger writes. It discards its data when Playwright stops the services.

The test uses **Workflow Duplex** for December 2025. It finds the rent, classifies the utility bill, closes December and reloads the page. It compares the 2025 CSV summaries and transaction rows with the expected dates and amounts. The downloaded file stays in the workflow folder under `test-results/`.

| Item | Expected result |
|---|---|
| Rent received on December 5 | $2,400.00 |
| Utilities paid on December 16 | $142.18 |
| NOI and cash flow after debt service | $2,257.82 |
| February 2026 utility bill | Excluded from the 2025 report |

## Manual fixture check

Manual fixture mode supplies sample data for page reads. Form submissions use the configured database. Use an isolated development database for manual write tests.

1. Follow the [local fixture setup](../README.md#run-locally-with-fixture-data) and sign in with the local site password.
2. Open `/real-estate?annualReportYear=2026`. Check the $980,000 portfolio value, report controls and property cards.
3. Open **Cedar Park Duplex**. Check the overview, performance trends, monthly review and financial details.
4. Open `/real-estate/annual-report?year=2026`. Download the CSV and inspect its filename and contents.
5. Open `/real-estate/rules`. Check the rule form without submitting it.
6. Repeat navigation on a narrow viewport. Check the header navigation and look for horizontal scrolling on each page.

Fixture properties have empty map coordinates and photo URLs. Keep the Mapbox token empty. Fixture mode is for local development and throws an error in production.

## Automated checks

The [Playwright configuration](../playwright.config.ts) runs the [smoke tests](../tests/e2e/real-estate-smoke.spec.ts) on desktop Chromium and an emulated Pixel 5. The tests check portfolio-to-property navigation, the annual CSV download, header navigation and the rules page.

Each test worker signs in once and keeps its session in memory. Each test receives a fresh browser context with that session.

Install project dependencies with `npm ci`. If Chromium is missing, run `npx playwright install chromium`. Playwright downloads Chromium to its shared browser cache.

| Command | Effect |
|---|---|
| `npm run verify:workflow` | Runs the isolated month-to-CSV test. |
| `npm run test:e2e` | Starts the read-only fixture app on port 3100 and runs both browser projects. |
| `npm run test:e2e:headed` | Shows the browser during the smoke tests. |
| `npm run test:e2e:ui` | Opens the smoke tests in the Playwright UI. |
| `npm run verify:browser` | Runs lint, unit tests, the desktop and mobile smoke tests, the month-to-CSV test and a production build. |

For smoke tests against an existing local fixture server, set `PLAYWRIGHT_BASE_URL` to its loopback origin and `ASSETBOARD_TEST_PASSWORD` to its test password. Start that server with fixture reads, Plaid disabled, mock valuation and isolated database credentials. The month-to-CSV test always starts its own services.
