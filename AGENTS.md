# AssetBoard

AssetBoard is the current name of the project formerly called WealthVibe. Use AssetBoard for current project guidance; retain legacy names where required by identifiers, migrations, or historical records.

## Product Direction

- Build a practical real estate asset-management MVP. Recommend next steps by asset-management usefulness: rent collection tracking, expense transaction classification, monthly/YTD performance, and annual tax/accounting exports. Add portfolio rollups after property-level workflows are stable.
- Make property detail a performance dashboard: key metrics first, charts before workflow forms, monthly rent/expense review, and setup/admin actions in small icons or modals. Avoid large setup boxes after setup, especially for bank connections.
- Use dropdowns/details for long transaction lists. Keep destructive labels explicit, such as `Delete Property`.
- Keep customer-facing valuation generic (`Current Value` or `Property Valuation`); do not foreground RentCast or other vendors unless required.

## Transactions and Metrics

- Use actual transaction-ledger/bank data as the source of truth when available, ahead of manual or scheduled expense estimates.
- Use recorded transactions for YTD metrics and keep calculations consistent and easy to explain. YTD cumulative metrics use year-to-date totals; only monthly-average metrics divide by elapsed months. Label the period and calculation basis clearly.

## Integrations and Development

- Preserve the established Next.js, npm/package-lock, and Supabase workflow. Apply the global simple-schema and cleanup-migration rules to Supabase, including obsolete fields/tables when removing features.
- Plaid is the preferred bank connection provider; do not add other bank-link integrations unless explicitly requested. Keep bank workflows manual-first; do not introduce background Plaid sync, additional Plaid products, or live calls without reviewing product need and cost.
- Protect RentCast free-plan quotas. Use mock providers and cached/stored values for normal development; do not make live API calls merely to test UI behavior without explicit approval.
- Leave `BANK_TRANSACTION_PROVIDER` empty to disable Plaid for normal local work. Keep `PROPERTY_VALUATION_PROVIDER=mock`. For deterministic browser verification, use the documented `ASSETBOARD_E2E_FIXTURES=1` workflow in `docs/browser-verification.md`; consult `docs/plaid-production-readiness.md` for production bank integration.
- After meaningful code changes, run `npm run lint` and `npm run build`, plus focused existing tests relevant to the change. Browser verification remains fixture-based; follow the global requirement for explicit permission before starting a dev server.

## Reporting

- Preserve and improve the existing annual CSV export for rent and expense transactions; prioritize CSV before additional PDF or Excel reporting.
- Support tax/accounting review with date, type, category, description, account, amount, property, and memo when available. Keep annual reporting and YTD metrics consistent with actual recorded transactions.
