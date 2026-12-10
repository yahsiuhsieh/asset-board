# Browser verification

Use local fixture mode to check the portfolio, property dashboard and annual export with predictable financial data. Page reads use fixture properties. Form submissions can still reach server actions and the configured database. Use an isolated development database for write tests.

## Manual fixture check

1. Follow the [local fixture setup](../README.md#run-locally-with-fixture-data) and sign in with the local site password.
2. Open `/real-estate?annualReportYear=2026`. Check the $980,000 portfolio value, report controls and property cards.
3. Open **Cedar Park Duplex**. Check the overview, performance trends, monthly review and financial details.
4. Open `/real-estate/annual-report?year=2026`. Download the CSV and inspect its filename and contents.
5. Open `/real-estate/rules`. Check the rule form without submitting it.
6. Repeat navigation on a narrow viewport. Check the header navigation and look for horizontal scrolling on each page.

Fixture properties have empty map coordinates and photo URLs. Keep the Mapbox token empty. Fixture mode is for local development and throws an error in production.

## Automated checks

The [Playwright configuration](../playwright.config.ts) runs the [smoke tests](../tests/e2e/real-estate-smoke.spec.ts) on desktop Chromium and an emulated Pixel 5. The tests check portfolio-to-property navigation, the annual CSV download, header navigation and the rules page.

**Current login limitation.** The smoke suite opens protected pages in a new browser context. It has no login step or saved session. With the site password gate active, the suite redirects to login before the protected-page assertions. Manual verification requires a separate signed-in session.

Install the project dependencies with `npm ci`. If the Chromium binary is missing, run `npx playwright install chromium` using the installed Playwright package. This downloads a browser to Playwright's shared cache.

| Command | Effect |
| --- | --- |
| `npm run test:e2e` | Starts a fixture development server on port 3100 and runs both projects. The port must be free. |
| `npm run test:e2e:headed` | Runs with a visible browser. |
| `npm run test:e2e:ui` | Opens the Playwright test UI. |
| `npm run verify:browser` | Runs lint, a production build and the smoke suite in sequence. |

To use an existing local fixture server, set `PLAYWRIGHT_BASE_URL` to its origin when running the tests. In that mode Playwright leaves server configuration to the operator. Configure the server with fixture mode, mock bank and valuation providers, an empty Mapbox token and the local site password. The same login limitation applies.
