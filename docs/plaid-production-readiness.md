# Plaid bank connections

## Configure the deployment

| Setting | Purpose |
| --- | --- |
| `BANK_TRANSACTION_PROVIDER` | Every Plaid API call requires `plaid`. Leave this empty for local development. Existing `mock` settings also disable Plaid. |
| `PLAID_ENV`, `PLAID_CLIENT_ID`, `PLAID_SECRET` | Use the credentials for the selected environment, `sandbox` or `production`. Keep the secret server-side. |
| `PLAID_REDIRECT_URI` | Register the exact app origin and `/real-estate/plaid/oauth` path in the Plaid Dashboard. |
| `PLAID_COUNTRY_CODES` | Supported country codes for Link. The default is `US`. |
| `PLAID_TRANSACTIONS_DAYS_REQUESTED` | Requested history for initial Link. The default is 365 days. |
| `NEXT_PUBLIC_ALLOW_DIRECT_PLAID_LINK` | Set to `1` for owner setup. Use `0` for normal operation. |
| `NEXT_PUBLIC_ACCOUNT_LINKING_REQUEST_EMAIL` | Optional owner contact when direct linking is disabled. |

## Connect, reuse or repair an account

1. Before the first production connection, verify the flow in Sandbox and review the production plan in the Plaid Dashboard. [Plaid billing](https://plaid.com/docs/account/billing/)
2. For a new account, temporarily enable direct linking and redeploy. For local Sandbox testing, restart the development server.
3. Sign in, open the property and choose **Add Accounts**. Select the accounts this property needs. Initial Link requests the Transactions product.
4. Disable direct linking and redeploy. For local testing, restart the server.
5. Run **Check & Sync**. Review the account, posted transactions and one month's classifications before closing the month. Verify the annual CSV and check Plaid usage.

For a second property that uses the same account, link the existing connection. This reuses the Plaid Item. For a disconnected account, choose **Reconnect**. Update mode repairs the existing Item. Direct Link checks for matching connections before saving a new account.

## What calls Plaid

| Workflow | Requests and limits |
| --- | --- |
| Add Accounts | Creates a Link token, exchanges the public token and reads the selected accounts. |
| Reconnect | Creates a Link token in update mode. |
| Check & Sync | Checks Item health and fetches posted transactions for a 60-day window, subject to a five-minute account sync cooldown. |
| Find rent or expenses | Uses stored raw transactions when coverage includes the requested dates and is fresh within 12 hours. Otherwise it can fetch transactions. When rent is missing, the search includes ten days on each side of the review month. |
| Close or scheduled monthly review | Can run the same rent and expense sync before assessing the month. See the [job schedule and dry-run procedure](operations.md#scheduled-jobs). |
| Remove bank connection | Calls `/item/remove` when removing the last locally tracked connection to the Item. The check includes disconnected accounts. |

Ignore unrelated transactions during review. To correct a classification, return the entry to pending and review it again. Remove a bank connection when the property no longer uses the account. Remove all its connections before deleting the property. Check Plaid Dashboard usage after removing the final connection.

The integration skips pending bank transactions. It uses neither webhooks nor on-demand transaction refresh. Before adding a product, a refresh, a balance lookup or another scheduled call, identify the user need, expected call frequency and billing terms. Check whether the stored data already supports the workflow. [Transactions API](https://plaid.com/docs/api/products/transactions/) · [Items API](https://plaid.com/docs/api/items/)
