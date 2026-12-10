// Override local configuration before Next.js reads .env.local.
export const testPassword = "assetboard-local-fixture";
export const workflowOrigin = "http://127.0.0.1:3102";
export const storeOrigin = "http://127.0.0.1:3103";

export const isolatedEnvironment = {
  ASSETBOARD_SITE_PASSWORD: testPassword,
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:1",
  SUPABASE_SERVICE_ROLE_KEY: "fixture-only",
  PLAID_CLIENT_ID: "", PLAID_SECRET: "", PLAID_REDIRECT_URI: "",
  BANK_TRANSACTION_PROVIDER: "mock", PROPERTY_VALUATION_PROVIDER: "mock",
  RENTCAST_API_KEY: "", RESEND_API_KEY: "", CRON_SECRET: "",
  NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN: "", NEXT_PUBLIC_ALLOW_DIRECT_PLAID_LINK: "false",
  MONTHLY_REVIEW_NOTIFY_EMAIL_FROM: "", MONTHLY_REVIEW_NOTIFY_EMAIL_TO: "",
  NEXT_TELEMETRY_DISABLED: "1"
};
