# AssetBoard operations

## Deploy to production

1. Confirm the target Supabase project and the Vercel Production environment. Record the current production commit and database migration version.
2. Run the [repository checks](../README.md#verification) against the release commit.
3. Review pending [SQL migrations](../supabase/migrations) in filename order. Back up the affected data before changing the production schema.
4. For a change that requires new database objects, apply the compatible migration first. Verify the objects in Supabase. A Git push deploys the app separately.
5. Push the tested commit to `main`. In Vercel, open the AssetBoard deployment and match the full commit SHA. Confirm the **Production** environment and **Ready** status.
6. Open the production URL and sign in. Open the portfolio and one property to confirm that protected pages can read the database.

For a failed build, inspect the Vercel build log for that commit. Before restoring an earlier app deployment, check its compatibility with the current schema. Restoring an app deployment leaves the database at its current migration version.

### Verify transaction ownership

The ledger stores each property's decision about a raw bank transaction. Pending and ignored rows can exist for several properties. A partial unique index permits one rent or expense claim per raw transaction ID. Run this read-only check before applying the ownership migration. Each returned row needs an owner decision.

```sql
select raw_bank_transaction_id, array_agg(distinct asset_id) as claiming_properties
from public.real_estate_property_transactions
where raw_bank_transaction_id is not null
  and classification in ('rental_income', 'expense')
group by raw_bank_transaction_id
having count(distinct asset_id) > 1;
```

After applying the migration, inspect the installed index definition. Check that it is unique on the raw ID and restricted to the two claiming classifications.

```sql
select indexdef
from pg_indexes
where schemaname = 'public'
  and tablename = 'real_estate_property_transactions'
  and indexname = 'real_estate_property_transactions_raw_claim_unique';
```

The [expense assignment migration](../supabase/migrations/20261207020000_assign_property_expense.sql) adds the database function used by manual review and expense rules. Apply it before deploying either workflow. Each assignment records the expense on the target property and marks the source entry as ignored in one transaction.

### Database and storage

The first repository migration extends an existing schema. For a fresh environment, restore the base `assets` and `real_estate_properties` schema and their relationship before applying the migrations. Property photos use the private `property-photos` bucket. Include private storage objects as well as database records in backups.

AssetBoard uses the server's `service_role` key for financial tables. The financial table access migration enables row-level security and revokes direct access for `anon` and `authenticated`. Apply database migrations separately from the web deployment.

For a static aerial cover, store the WebP at `<asset_id>/aerial/<filename>.webp` in that private bucket. Set its custom metadata to the numeric image aspect ratio (`aspect`), normalized marker coordinates (`x` and `y`, from 0 to 1), and image attribution (`credit`). Verify the uploaded file before assigning its path to `cover_photo_storage_path`. The deployed app uses the signed cover URL and this metadata. Files under `private/portfolio-scenes/` are local previews.

The monthly review uses the assigned rent month for credits, with the posting month as fallback. Debits use the posting month. For example, December 28 rent assigned to January appears in January's rent review and in the previous calendar year's annual CSV. An expense posted on December 28 belongs to December.

## Environment settings

Use [the environment example](../.env.example) for local setup. Store production secrets in the Vercel Production environment. Rebuild the deployment after changes to browser-visible `NEXT_PUBLIC_*` settings.

| Setting | Operational use |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Database and private storage. Keep the service-role key server-side. |
| `ASSETBOARD_SITE_PASSWORD` | Shared site login. The server verifies the signed cookie for 24 hours. To revoke existing sessions, change the password and redeploy. Restart a local server after updating its password. |
| `CRON_SECRET` | Bearer credential for the three scheduled GET routes below. |
| `ASSETBOARD_APP_URL` | Base URL for links in report emails. Set it to the production origin. |
| `RESEND_API_KEY`, `MONTHLY_REVIEW_NOTIFY_EMAIL_FROM`, `MONTHLY_REVIEW_NOTIFY_EMAIL_TO` | Both report jobs use these delivery settings. Missing settings produce a skipped notification. |
| `BANK_TRANSACTION_PROVIDER` | Leave this empty locally to disable Plaid. Plaid calls require `plaid`. See the [bank connection guide](plaid-production-readiness.md) for Link and account settings. |
| `PROPERTY_VALUATION_PROVIDER`, `RENTCAST_API_KEY` | Use `mock` locally. Set `rentcast` and its key for live valuation requests. Production rejects mock valuation. |
| `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN` | Browser map token. Leave it empty for fixture verification. |
| `ASSETBOARD_E2E_FIXTURES` | Set to `1` for local fixture reads. Production rejects fixture mode. |

Valuation sync is disabled in mock and fixture modes. Only live provider estimates can be saved through valuation sync. With fixture mode off, the app uses the configured Supabase database. Use an isolated development database for write workflows. The site password grants shared access and does not identify individual editors.

## Scheduled jobs

Vercel uses the UTC schedules in [vercel.json](../vercel.json). Manual requests require the header `Authorization: Bearer <CRON_SECRET>`.

| GET route | Schedule (UTC) | Effects |
| --- | --- | --- |
| `/api/cron/supabase-keepalive` | Daily at 15:00 | Updates ten of fifty rotating database slots. Each call writes to Supabase. |
| `/api/jobs/monthly-real-estate-review` | Day 5 at 14:00 | Reviews the previous month. Can fetch bank transactions, apply rules, close eligible months and send a summary. |
| `/api/jobs/semiannual-real-estate-report` | January 10 and July 10 at 14:00 | Sends the previous full year's report in January and the current January–June report in July. |

Preview either report job with `dryRun=1`. For example, use `?reviewMonth=2026-02&dryRun=1` for the monthly review, or `?year=2026&throughMonth=2026-06&dryRun=1` for the June report. The preview reads stored data and skips bank sync, month closure and email delivery.

Check the response body as well as the HTTP status. For monthly review, inspect each property's outcome and blockers. A closed month can still have a rent variance. The monthly summary and email flag the difference for review. For both report jobs, inspect `result.notification.status`. A skipped email can return HTTP 200. A delivery failure returns 502. Before retrying a live job, check month status and email delivery because an earlier run may already have completed part of the work.

## Data cleanup

Confirm the Supabase project configured in your environment before running either cleanup script. Start with a dry run.

```sh
npm run cleanup:real-estate-mock-data
```

The script identifies mock transactions and valuation snapshots. Inspect the proposed changes before adding `-- --apply`. An apply run writes a JSON backup in `tmp/`. Restrict access to those financial records. Mock cleanup can reopen affected reviews.
