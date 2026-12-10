import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

async function loadTsModule(relativePath, mocks = {}) {
  const source = await readFile(new URL(relativePath, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      esModuleInterop: true,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020
    }
  });
  const module = { exports: {} };

  vm.runInNewContext(
    outputText,
    {
      exports: module.exports,
      fetch: async () => {
        throw new Error("Unexpected fetch call.");
      },
      module,
      process,
      require: (specifier) => {
        if (specifier in mocks) {
          return mocks[specifier];
        }

        throw new Error(`Unexpected require: ${specifier}`);
      }
    },
    {
      filename: relativePath
    }
  );

  return module.exports;
}

const monthlyReviewHelpers = await loadTsModule("../lib/real-estate-monthly-review.ts");
const emailHelpers = await loadTsModule("../lib/real-estate-monthly-review-email.ts", {
  "@/lib/report-email": await loadTsModule("../lib/report-email.ts")
});

function createServiceMocks({
  coverageStatus = "complete",
  getProperty,
  onSupabase = () => {
    throw new Error("Unexpected Supabase call.");
  },
  onFetchPlaidBankTransactions = () => {
    throw new Error("Unexpected bank transaction fetch.");
  }
} = {}) {
  class PlaidItemDisconnectedError extends Error {}

  return {
    "@/lib/banking/transaction-provider": {
      fetchPlaidBankTransactions: onFetchPlaidBankTransactions,
      PlaidItemDisconnectedError
    },
    "@/lib/real-estate": {
      getActiveRealEstateTransactionRules: async () => [],
      getRealEstateAssetDetail: async () => getProperty()
    },
    "@/lib/real-estate-bank-connections": {
      getPlaidItemConnectionKey: (connection) =>
        connection.provider_item_id || connection.access_token,
      getUniquePlaidAccountConnections: (connections) => connections
    },
    "@/lib/real-estate-data-coverage": {
      getMonthlyDataCoverageAssessment: (_property, month) => ({
        accounts: [],
        activeAccountCount: 1,
        closedAt: null,
        disconnectedAccountCount: 0,
        endDate: `${month.slice(0, 7)}-30`,
        isReviewMonthComplete: true,
        reviewMonth: month.slice(0, 7),
        startDate: `${month.slice(0, 7)}-01`,
        status: coverageStatus
      }),
      isMonthlyDataCoverageCloseBlocked: (assessment) =>
        assessment.status === "needs_reconnect" || assessment.status === "needs_sync"
    },
    "@/lib/real-estate-monthly-review": monthlyReviewHelpers,
    "@/lib/real-estate-monthly-transaction-sync": {
      filterRentCreditDecisionsForReviewScope: () => [],
      getMonthlyExpenseDebitSyncDecisions: () => [],
      getMonthlyRentCreditSyncDecisions: () => []
    },
    "@/lib/real-estate-transaction-ownership": {
      getClaimedRawBankTransactionIdsForOtherAssets: () => new Set(),
      getPendingRawBankTransactionCleanupDescriptionsByRawId: () => new Map(),
      getPendingRawBankTransactionIdsClaimedByOtherAssets: () => new Set(),
      getUnreviewedRawBankTransactionClaimDescriptionsByRawId: () => new Map(),
      isRawBankTransactionClaimingClassification: (classification) =>
        classification === "rental_income" || classification === "expense"
    },
    "@/lib/real-estate-transaction-rules": {
      findMatchingTransactionRule: () => null
    },
    "@/lib/supabase/server": {
      createServerSupabaseClient: onSupabase
    }
  };
}

async function loadServiceModule(options = {}) {
  return loadTsModule(
    "../lib/real-estate-monthly-review-service.ts",
    createServiceMocks(options)
  );
}

async function loadAutoReviewModule(serviceMock = {}) {
  return loadTsModule("../lib/real-estate-monthly-auto-review.ts", {
    "@/lib/real-estate": {
      getRealEstateAssetsWithCoverPhoto: async () => []
    },
    "@/lib/real-estate-monthly-review": monthlyReviewHelpers,
    "@/lib/real-estate-monthly-review-email": emailHelpers,
    "@/lib/real-estate-monthly-review-service": {
      closeRealEstateMonthlyReview: async () => {
        throw new Error("Unexpected close call.");
      },
      MONTHLY_AUTO_REVIEW_CLOSE_NOTE:
        "Automatically closed by monthly auto review after rent and expense sync.",
      ...serviceMock
    }
  });
}

function transaction(overrides) {
  return {
    accountId: "account-id",
    accountName: "Operating Checking",
    amount: 1000,
    assetId: "property-1",
    bankConnectionId: null,
    category: null,
    classification: "rental_income",
    description: "Rent",
    direction: "credit",
    id: "transaction-id",
    memo: null,
    note: null,
    postedAt: "2026-06-03",
    provider: "plaid",
    providerTransactionId: "provider-transaction-id",
    rawBankTransactionId: null,
    rentPeriodMonth: "2026-06-01",
    ...overrides
  };
}

function property(overrides = {}) {
  return {
    address: "123 Main St",
    annualOperatingExpenses: 0,
    bankConnections: [],
    buildingCost: 0,
    cashInvested: 100000,
    coverPhoto: null,
    currentMarketValue: 200000,
    id: "property-1",
    landCost: 0,
    monthlyMortgage: 0,
    monthlyRent: 1000,
    monthlyReviews: [],
    name: "Test Property",
    propertyTransactions: [
      transaction({ amount: 1000, classification: "rental_income" })
    ],
    purchasedAt: "2026-01-01",
    purchasePrice: 200000,
    remainingMortgageBalance: 0,
    rentalStatus: "rented",
    snapshots: [],
    totalDepreciation: 0,
    ...overrides
  };
}

function closeResult(overrides = {}) {
  return {
    affectedAssetIds: [],
    assessment: {
      closedAt: null,
      expenseStatus: "ready",
      ignoredExpenseCount: 0,
      isReadyToClose: true,
      isReviewMonthComplete: true,
      missingExpenseCategoryCount: 0,
      note: null,
      recordedExpenseCount: 0,
      recordedExpenses: 0,
      rentCollected: 1000,
      rentStatus: "ready",
      reviewMonth: "2026-06",
      reviewMonthDate: "2026-06-01",
      status: "ready_to_close",
      targetRent: 1000,
      unclassifiedExpenseCount: 0,
      unclassifiedRentCreditCount: 0
    },
    blockers: [],
    coverageAssessment: null,
    expenseSyncResult: null,
    message: "",
    rentSyncResult: null,
    status: "closed",
    wroteLedgerRows: false,
    ...overrides
  };
}

test("previous month calculation uses UTC and handles year boundaries", async () => {
  const autoReview = await loadAutoReviewModule();

  assert.equal(
    autoReview.getPreviousReviewMonth(new Date("2026-07-05T14:00:00.000Z")),
    "2026-06"
  );
  assert.equal(
    autoReview.getPreviousReviewMonth(new Date("2026-01-05T14:00:00.000Z")),
    "2025-12"
  );
});

test("close blocker mapping includes review, category, and bank coverage blockers", async () => {
  const service = await loadServiceModule();
  const reviewBlockers = service.getMonthlyReviewCloseBlockers({
    isReviewMonthComplete: true,
    missingExpenseCategoryCount: 1,
    rentStatus: "needs_review",
    reviewMonth: "2026-06",
    unclassifiedExpenseCount: 3,
    unclassifiedRentCreditCount: 2
  });

  assert.deepEqual(Array.from(reviewBlockers), [
    "rent not ready",
    "2 rent credits need review",
    "3 expense transactions need review",
    "1 expense transaction is missing category"
  ]);
  assert.deepEqual(
    Array.from(service.getMonthlyDataCoverageCloseBlockers({ status: "needs_sync" })),
    ["bank coverage needs sync"]
  );
  assert.deepEqual(
    Array.from(
      service.getMonthlyDataCoverageCloseBlockers({ status: "needs_reconnect" })
    ),
    ["bank account needs reconnect"]
  );
});

test("dry run passes through as read-only and returns would-close summary", async () => {
  const autoReview = await loadAutoReviewModule();
  const closeCalls = [];
  const sendCalls = [];
  const result = await autoReview.runMonthlyRealEstateAutoReview({
    dependencies: {
      closeMonthlyReview: async (input) => {
        closeCalls.push(input);
        return closeResult({ status: "would_close" });
      },
      loadProperties: async () => [property()],
      sendEmail: async (input) => {
        sendCalls.push(input);
        return {
          html: "<p>dry</p>",
          status: "dry_run",
          subject: "dry",
          text: "dry",
          warning: "Dry run: email was not sent."
        };
      }
    },
    dryRun: true,
    now: new Date("2026-07-05T14:00:00.000Z"),
    reviewMonth: "2026-06"
  });

  assert.equal(closeCalls.length, 1);
  assert.equal(closeCalls[0].dryRun, true);
  assert.equal(closeCalls[0].reviewMonth, "2026-06-01");
  assert.equal(sendCalls.length, 1);
  assert.equal(sendCalls[0].summary.dryRun, true);
  assert.equal(result.properties[0].status, "would_close");
  assert.equal(result.notification.status, "dry_run");
});

test("service dry run does not write a close row", async () => {
  let supabaseCalls = 0;
  const currentProperty = property();
  const service = await loadServiceModule({
    getProperty: () => currentProperty,
    onSupabase: () => {
      supabaseCalls += 1;
      throw new Error("Dry run should not create Supabase client.");
    }
  });
  const result = await service.closeRealEstateMonthlyReview({
    assetId: currentProperty.id,
    dryRun: true,
    note: "dry",
    now: new Date("2026-07-05T14:00:00.000Z"),
    reviewMonth: "2026-06-01"
  });

  assert.equal(result.status, "would_close");
  assert.equal(supabaseCalls, 0);
});

test("already closed month skips writes and returns closed", async () => {
  let supabaseCalls = 0;
  const currentProperty = property({
    monthlyReviews: [
      {
        assetId: "property-1",
        closedAt: "2026-07-01T00:00:00.000Z",
        id: "review-1",
        note: null,
        reviewMonth: "2026-06-01"
      }
    ]
  });
  const service = await loadServiceModule({
    getProperty: () => currentProperty,
    onSupabase: () => {
      supabaseCalls += 1;
      throw new Error("Already closed month should not create Supabase client.");
    }
  });
  const result = await service.closeRealEstateMonthlyReview({
    assetId: currentProperty.id,
    note: "close",
    now: new Date("2026-07-05T14:00:00.000Z"),
    reviewMonth: "2026-06-01"
  });

  assert.equal(result.status, "closed");
  assert.equal(supabaseCalls, 0);
});

test("sync errors become property blockers without stopping the batch", async () => {
  const autoReview = await loadAutoReviewModule();
  const result = await autoReview.runMonthlyRealEstateAutoReview({
    dependencies: {
      closeMonthlyReview: async () => {
        throw new Error("Plaid item disconnected");
      },
      loadProperties: async () => [property()],
      sendEmail: async ({ summary }) => ({
        html: "<p>needs review</p>",
        status: "dry_run",
        subject: summary.requiresReview ? "needs" : "closed",
        text: "needs review",
        warning: "mock"
      })
    },
    dryRun: true,
    now: new Date("2026-07-05T14:00:00.000Z"),
    reviewMonth: "2026-06"
  });

  assert.equal(result.requiresReview, true);
  assert.equal(result.properties[0].status, "error");
  assert.deepEqual(Array.from(result.properties[0].blockers), [
    "sync error: Plaid item disconnected"
  ]);
});

test("email renderer uses financial summary metrics and short needs-review subject", () => {
  const rendered = emailHelpers.renderMonthlyReviewEmail({
    dryRun: false,
    properties: [
      {
        assetId: "property-1",
        blockers: ["bank coverage needs sync"],
        error: null,
        expenseStatus: "needs_review",
        expenseTransactionsNeedingReview: 3,
        propertyName: "Test Property",
        recordedExpenseCount: 2,
        recordedExpenses: 450,
        rentCollected: 0,
        rentCreditsNeedingReview: 1,
        rentStatus: "needs_review",
        reviewUrl:
          "https://assetboard.example/real-estate/property-1/monthly-review?reviewMonth=2026-06",
        status: "blocked",
        targetRent: 1000
      }
    ],
    requiresReview: true,
    reviewMonth: "2026-06"
  });

  assert.equal(
    rendered.subject,
    "Monthly Review Needs Review: 2026-06"
  );
  assert.match(rendered.html, /<table/);
  assert.match(rendered.html, /Rent received: \$0 \/ \$1,000/);
  assert.match(rendered.html, /Recorded expenses: \$450/);
  assert.match(rendered.html, /Expense transactions: 2/);
  assert.match(rendered.html, /Rent credits needing review: 1/);
  assert.match(rendered.html, /Expense transactions needing review: 3/);
  assert.match(
    rendered.html,
    /color:#991b1b;font-weight:700;">Rent received: \$0 \/ \$1,000/
  );
  assert.match(rendered.html, /bank coverage needs sync/);
  assert.match(rendered.html, /Open monthly review/);
  assert.doesNotMatch(rendered.html, /Rent synced/);
  assert.doesNotMatch(rendered.html, /Rule-matched expenses/);
  assert.match(rendered.text, /Test Property: Needs review/);
  assert.match(rendered.text, /Rent received: \$0 \/ \$1,000/);
  assert.match(rendered.text, /Review: https:\/\/assetboard\.example/);
});

test("email renderer uses closed subject and final metrics for closed months", () => {
  const rendered = emailHelpers.renderMonthlyReviewEmail({
    dryRun: false,
    properties: [
      {
        assetId: "property-1",
        blockers: [],
        error: null,
        expenseStatus: "ready",
        expenseTransactionsNeedingReview: 0,
        propertyName: "Closed Property",
        recordedExpenseCount: 3,
        recordedExpenses: 875,
        rentCollected: 1800,
        rentCreditsNeedingReview: 0,
        rentStatus: "ready",
        reviewUrl:
          "https://assetboard.example/real-estate/property-1/monthly-review?reviewMonth=2026-06",
        status: "closed",
        targetRent: 1800
      }
    ],
    requiresReview: false,
    reviewMonth: "2026-06"
  });

  assert.equal(rendered.subject, "Monthly Review Closed: 2026-06");
  assert.match(rendered.html, /Closed Property/);
  assert.match(rendered.html, /Closed/);
  assert.match(rendered.html, /Rent received: \$1,800 \/ \$1,800/);
  assert.match(rendered.html, /Recorded expenses: \$875/);
  assert.match(rendered.html, /Expense transactions: 3/);
  assert.doesNotMatch(rendered.html, /Already closed/);
  assert.doesNotMatch(rendered.html, /Rent synced: 0/);
  assert.doesNotMatch(rendered.html, /Rule-matched expenses: 0/);
  assert.match(rendered.text, /Monthly Review Closed: 2026-06/);
  assert.match(rendered.text, /Rent received: \$1,800 \/ \$1,800/);
});

test("raw and legacy ledger writes retain their respective transaction identities", async () => {
  const writes = [];
  const service = await loadServiceModule({
    onSupabase: () => ({
      from(table) {
        assert.equal(table, "real_estate_property_transactions");
        return {
          async upsert(rows, { onConflict }) {
            writes.push({ ids: Array.from(rows, (row) => row.provider_transaction_id), onConflict });
            return { error: null };
          }
        };
      }
    })
  });
  await service.upsertPropertyTransactionLedgerRows([
    { provider_transaction_id: "raw-payment", raw_bank_transaction_id: "raw-id" },
    { provider_transaction_id: "legacy-payment", raw_bank_transaction_id: null }
  ], "Could not save rent credit");
  assert.deepEqual(writes, [
    { ids: ["raw-payment"], onConflict: "asset_id,raw_bank_transaction_id" },
    { ids: ["legacy-payment"], onConflict: "asset_id,provider,account_id,provider_transaction_id" }
  ]);
});

test("a stored raw transaction without a connection keeps its identity in the ledger", async () => {
  const raw = {
    id: "raw-id", provider: "plaid", provider_item_id: "item", provider_account_id: "checking",
    provider_transaction_id: "payment", bank_connection_id: null, account_name: "Checking",
    posted_at: "2026-12-28", title: "Rent", description: "January rent", memo: null,
    amount: "1200.50", direction: "credit"
  };
  const service = await loadServiceModule({
    onSupabase: () => ({
      from(table) {
        assert.equal(table, "real_estate_raw_bank_transactions");
        return {
          select() { return this; },
          eq(column, value) {
            assert.equal(column, "id");
            assert.equal(value, raw.id);
            return this;
          },
          single: async () => ({ data: raw, error: null })
        };
      }
    })
  });
  const transaction = await service.loadRawBankTransaction(raw.id);
  const row = service.buildPropertyTransactionLedgerRow({
    assetId: "property", category: null, classification: "rental_income", note: null,
    provider: "plaid", rentPeriodMonth: "2027-01-01", transaction, updatedAt: "2027-01-02"
  });
  assert.equal(row.raw_bank_transaction_id, raw.id);
  assert.equal(row.provider_transaction_id, raw.provider_transaction_id);
  assert.equal(row.bank_connection_id, null);
  assert.equal(row.amount, 1200.5);
  assert.equal(row.posted_at, "2026-12-28");
  assert.equal(service.getPropertyTransactionReviewMonth(row), "2027-01-01");
});

test("closed months show the same rent variance in the assessment, job result, HTML and text email", async () => {
  const job = await loadAutoReviewModule();
  for (const [amount, difference, message] of [
    [3507, -93, "Rent is $93 below target."],
    [3600.25, 0.25, "Rent is $0.25 above target."],
    [3600, 0, null]
  ]) {
    const asset = property({ monthlyRent: 3600, propertyTransactions: [transaction({ amount })] });
    const assessment = monthlyReviewHelpers.getMonthlyReviewAssessment(asset, "2026-06", new Date("2026-07-05"));
    assert.equal(assessment.isReadyToClose, true);
    assert.equal(assessment.rentVariance?.amount ?? 0, difference);
    assert.equal(assessment.rentVariance?.message ?? null, message);
    const result = await job.runMonthlyRealEstateAutoReview({
      reviewMonth: "2026-06",
      dependencies: {
        loadProperties: async () => [asset],
        closeMonthlyReview: async () => closeResult({ assessment, status: "closed" }),
        sendEmail: ({ summary }) => emailHelpers.sendMonthlyReviewEmail({ summary, env: {} })
      }
    });
    assert.equal(result.properties[0].closed, true);
    assert.equal(result.properties[0].rentVariance, assessment.rentVariance);
    assert.equal(result.requiresReview, Boolean(message));
    assert.equal(result.notification.subject, message ? "Monthly Review Needs Review: 2026-06" : "Monthly Review Closed: 2026-06");
    for (const body of [result.notification.html, result.notification.text]) {
      if (message) assert.ok(body.includes(message));
      else assert.ok(!body.includes("Rent variance"));
    }
  }
  const vacant = property({ rentalStatus: "vacant", propertyTransactions: [] });
  assert.equal(monthlyReviewHelpers.getMonthlyReviewAssessment(vacant, "2026-06").rentVariance, null);
});

test("report delivery preserves previews and handles Resend responses without a live request", async () => {
  const { sendReportEmail } = await loadTsModule("../lib/report-email.ts");
  const rendered = { html: "<p>Monthly report</p>", text: "Monthly report", subject: "June report" };
  const env = {
    RESEND_API_KEY: "fixture", MONTHLY_REVIEW_NOTIFY_EMAIL_FROM: "from@example.test",
    MONTHLY_REVIEW_NOTIFY_EMAIL_TO: "to@example.test", ASSETBOARD_APP_URL: "https://example.test"
  };
  const input = { rendered, dryRun: false, env, fallbackError: "Delivery failed." };
  let calls = 0;
  const fetchImpl = async (url, request) => {
    calls++;
    assert.equal(url, "https://api.resend.com/emails");
    assert.deepEqual(JSON.parse(request.body), { ...rendered, from: env.MONTHLY_REVIEW_NOTIFY_EMAIL_FROM, to: env.MONTHLY_REVIEW_NOTIFY_EMAIL_TO });
    return { ok: true, json: async () => ({ id: "fixture-id" }) };
  };
  const preview = await sendReportEmail({ ...input, dryRun: true, env: {}, fetchImpl });
  assert.equal(preview.status, "dry_run");
  assert.equal(preview.html, rendered.html);
  assert.equal((await sendReportEmail({ ...input, env: {}, fetchImpl })).status, "skipped");
  assert.equal(calls, 0);
  const sent = await sendReportEmail({ ...input, fetchImpl });
  assert.equal(sent.id, "fixture-id");
  assert.equal(sent.status, "sent");
  assert.equal(calls, 1);
  const rejected = await sendReportEmail({ ...input, fetchImpl: async () => ({
    ok: false, status: 422, json: async () => ({ message: "Invalid recipient" })
  }) });
  assert.equal(rejected.status, "failed");
  assert.equal(rejected.error, "Invalid recipient");
  assert.equal(rejected.text, rendered.text);
});

test("manual and rule assignment inputs call the same database function", async () => {
  const calls = [];
  const service = await loadServiceModule({
    onSupabase: () => ({ rpc: async (name, args) => {
      calls.push({ name, args });
      return { data: ["source", "target"], error: null };
    } })
  });
  const common = { assetId: "source", targetAssetId: "target", reviewMonth: "2026-06", category: "utilities", description: null, note: null };
  for (const key of [{ recordedTransactionId: "ledger" }, { rawBankTransactionId: "raw" }]) {
    assert.deepEqual(await service.assignPropertyExpense({ ...common, ...key }), ["source", "target"]);
  }
  assert.ok(calls.every(call => call.name === "assign_property_expense" && call.args.p_month === "2026-06-01"));
  assert.equal(calls[0].args.p_recorded_id, "ledger");
  assert.equal(calls[1].args.p_raw_id, "raw");
  await assert.rejects(service.assignPropertyExpense(common), /Refresh the expense review/);
  assert.equal(calls.length, 2);
});
