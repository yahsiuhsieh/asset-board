# AssetBoard

AssetBoard tracks rental properties, reviews bank transactions and exports an annual CSV for accounting review. Start in the portfolio to see property values and performance. Open a property to review its rent, expenses and monthly cash flow.

## Monthly workflow

1. Open the property and select the review month. Check bank coverage before reviewing transactions.
2. Review rent credits and assign the applicable rent month. Classify property expenses or ignore unrelated transactions. Reuse rules for recurring expenses.
3. Resolve open review items and close the month. A classified partial rent payment can qualify for closure. Compare collected rent with the target when reviewing a short payment.
4. Open the annual report to inspect property summaries and download the CSV with transaction details. Annual transaction totals use posting dates.

Treat account details, property addresses and exports as private financial records. Review the export with your accountant before filing.

## Run locally with fixture data

Use Node.js and npm with the checked-in lockfile. The current project checks ran with Node.js 24.15.0. Install project dependencies with `npm ci`. If you need a new local configuration, copy [.env.example](.env.example) to `.env.local`. Preserve any existing local configuration.

Set `ASSETBOARD_SITE_PASSWORD` to a local password. Start the app with fixture reads and mock providers:

```sh
ASSETBOARD_E2E_FIXTURES=1 BANK_TRANSACTION_PROVIDER=mock PROPERTY_VALUATION_PROVIDER=mock NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN= npm run dev
```

Open `http://localhost:3000`, sign in and select **Real Estate**. Fixture pages use sample data. Use a development Supabase project for workflows that save changes. For a database-backed session, turn fixture mode off and configure the database credentials in the [operations guide](docs/operations.md#environment-settings).

## Verification

```sh
npm run lint
npm run build
node --test scripts/test-*.mjs
```

The unit tests cover monthly review, transaction ownership, financial calculations, reports and provider controls. Run `npm run verify:workflow` to sign in, close a test month and check its annual CSV. For desktop and mobile checks, see [browser verification](docs/browser-verification.md). For live account setup, see [Plaid bank connections](docs/plaid-production-readiness.md).

## Screenshots

These screenshots use sample properties and financial records from the 2026 browser fixtures.

![Portfolio showing property values, year-to-date cash flow and rent collection](docs/screenshots/real-estate-portfolio.png)

![Property dashboard showing key metrics, monthly net cash flow and the rent review summary](docs/screenshots/property-dashboard.png)

![Annual report showing cash flow after debt service, property scorecards and CSV export](docs/screenshots/annual-report-preview.png)

## Deployment and maintenance

AssetBoard uses Next.js, Supabase and Vercel. The [operations guide](docs/operations.md) covers migration order, production deployment checks, site access, job schedules and cleanup scripts.
