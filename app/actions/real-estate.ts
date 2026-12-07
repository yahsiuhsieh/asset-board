"use server";

import { randomUUID } from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SITE_AUTH_COOKIE_NAME, verifySiteAuthCookie } from "@/lib/site-auth";
import { revalidatePath } from "next/cache";

import { normalizePropertyAddress } from "@/lib/addresses";
import {
  createPlaidBankLinkToken,
  createPlaidBankUpdateLinkToken,
  exchangePlaidPublicToken,
  getPlaidConnectionAccounts,
  getPlaidItemHealth,
  removePlaidItem,
  type BankTransaction,
  type BankTransactionProviderName,
  type PlaidConnectionAccount
} from "@/lib/banking/transaction-provider";
import { getRealEstateAssetDetail } from "@/lib/real-estate";
import { snapshotMetricLabels } from "@/lib/real-estate-history";
import { getLedgerWriteErrorMessage } from "@/lib/real-estate-transaction-ownership";
import {
  getMonthlyReviewAssessment,
  RENT_TRANSACTION_SEARCH_BUFFER_DAYS
} from "@/lib/real-estate-monthly-review";
import {
  closeRealEstateMonthlyReview,
  assignPropertyExpense,
  assertMonthlyReviewIsOpen,
  assertPropertyTransactionOwnerReviewIsOpen,
  assertRawBankTransactionCanBeClassified,
  buildPropertyTransactionLedgerRow,
  fetchPropertyConnectedBankTransactions,
  getPropertyTransactionReviewMonth,
  ignoreOtherPendingRowsForClaimedRawTransaction,
  isMonthlyReviewClosed,
  loadRawBankTransaction,
  syncPlaidRawBankTransactionsForConnections,
  updatePlaidConnectionGroup,
  upsertPropertyTransactionLedgerRows,
  type PropertyBankConnectionRow,
  type PropertyTransactionLedgerUpsertRow,
  type PropertyTransactionReviewOwnerRow,
  syncExpenseTransactionsForReviewMonth as runExpenseTransactionsForReviewMonth,
  syncRentCreditsForReviewMonth as runRentCreditsForReviewMonth
} from "@/lib/real-estate-monthly-review-service";
import {
  getPlaidAccountConnectionKey,
  getPlaidItemConnectionKey,
  getLinkablePlaidBankConnectionOptions,
  getReusablePlaidConnectionKey,
  getUniquePlaidAccountConnections,
  hasRecentPlaidAccountRawSync,
  type LinkablePlaidBankConnectionOption,
  type ReusablePlaidBankConnectionRow
} from "@/lib/real-estate-bank-connections";
import { createServerSupabaseClient, readAllRows } from "@/lib/supabase/server";
import { fetchPropertyValuation } from "@/lib/valuations/property-valuation-provider";
import {
  getPropertyValuationUsageStatus,
  recordPropertyValuationUsage
} from "@/lib/valuations/property-valuation-usage";
import type {
  RealEstateExpenseCategory,
  RealEstateMetricType,
  RealEstateRentalStatus,
  RealEstateTransactionClassification,
  ValuationProvider
} from "@/types/wealth";

async function requireSiteAccess() {
  const cookieStore = await cookies();
  if (!(await verifySiteAuthCookie(cookieStore.get(SITE_AUTH_COOKIE_NAME)?.value))) {
    redirect("/login");
  }
}

const PROPERTY_PHOTO_BUCKET = "property-photos";
const MAX_PHOTO_SIZE = 10 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MIN_RENT_CREDIT_REVIEW_AMOUNT = 10;
const MANUAL_PLAID_SYNC_DAYS = 60;
const MANUAL_PLAID_SYNC_COOLDOWN_MS = 5 * 60 * 1000;

export interface RealEstateActionState {
  status: "idle" | "success" | "error";
  message: string;
}

export interface RentTransactionMatch {
  id: string;
  connectionId: string;
  rawBankTransactionId: string | null;
  postedAt: string;
  title: string;
  memo: string;
  description: string;
  amount: number;
  accountName: string;
  classification: RealEstateTransactionClassification | null;
  recordedTransactionId: string | null;
  rentPeriodMonth: string | null;
  amountMatchesTarget: boolean;
}

export interface RentTransactionMatchState extends RealEstateActionState {
  provider: string;
  matchMonth: string;
  matches: RentTransactionMatch[];
}

export interface ExpenseTransactionPreview {
  id: string;
  connectionId: string;
  rawBankTransactionId: string | null;
  postedAt: string;
  description: string;
  amount: number;
  accountName: string;
  classification: RealEstateTransactionClassification | null;
  recordedTransactionId: string | null;
}

export interface ExpenseTransactionPreviewState extends RealEstateActionState {
  provider: string;
  reviewMonth: string;
  transactions: ExpenseTransactionPreview[];
}

export interface PlaidLinkTokenState extends RealEstateActionState {
  linkToken: string | null;
}

export interface LinkablePlaidBankConnectionsState extends RealEstateActionState {
  connections: LinkablePlaidBankConnectionOption[];
}

const successState = (message: string): RealEstateActionState => ({
  status: "success",
  message
});

const errorState = (message: string): RealEstateActionState => ({
  status: "error",
  message
});

function revalidatePropertyPages(assetId?: string) {
  revalidatePath("/");
  revalidatePath("/real-estate");

  if (assetId) {
    revalidatePath(`/real-estate/${assetId}`);
  }
}

function revalidateTransactionRulesPages(assetId?: string | null) {
  revalidatePropertyPages(assetId ?? undefined);
  revalidatePath("/real-estate/rules");
}

function readText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function readMoney(formData: FormData, key: string): number {
  const rawValue = readText(formData, key);

  if (!rawValue) {
    return 0;
  }

  const value = Number(rawValue);

  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${key} must be a positive number.`);
  }

  return value;
}

function readOptionalNumber(formData: FormData, key: string): number | null {
  const rawValue = readText(formData, key);

  if (!rawValue) {
    return null;
  }

  const value = Number(rawValue);

  if (!Number.isFinite(value)) {
    throw new Error(`${key} must be a number.`);
  }

  return value;
}

function readCoordinate(formData: FormData, key: string): number | null {
  const rawValue = readText(formData, key).replace(",", ".");

  if (!rawValue) {
    return null;
  }

  const value = Number(rawValue);

  if (!Number.isFinite(value)) {
    throw new Error(`${key} must be a number.`);
  }

  return value;
}

function readMapZoom(formData: FormData): number {
  const value = readOptionalNumber(formData, "mapZoom");

  if (value == null) {
    return 12;
  }

  if (value < 1 || value > 20) {
    throw new Error("mapZoom must be between 1 and 20.");
  }

  return Math.round(value);
}

function readMonthStart(formData: FormData, key: string): string {
  const rawValue = readText(formData, key);

  if (/^\d{4}-\d{2}$/.test(rawValue)) {
    return `${rawValue}-01`;
  }

  if (/^\d{4}-\d{2}-01$/.test(rawValue)) {
    return rawValue;
  }

  throw new Error(`${key} must be a valid month.`);
}

function readOptionalDate(formData: FormData, key: string): string | null {
  const value = readText(formData, key);

  if (!value) {
    return null;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`${key} must be a valid date.`);
  }

  return value;
}

function readRentalStatus(formData: FormData): RealEstateRentalStatus {
  const value = readText(formData, "rentalStatus") || "rented";

  if (value !== "rented" && value !== "vacant") {
    throw new Error("Choose whether this property is rented or vacant.");
  }

  return value;
}

function getMonthRange(monthStart: string): { startDate: string; endDate: string } {
  const start = new Date(`${monthStart}T00:00:00.000Z`);
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
  const endOfMonth = new Date(end.getTime() - 24 * 60 * 60 * 1000);

  return {
    startDate: monthStart,
    endDate: endOfMonth.toISOString().slice(0, 10)
  };
}

function getBufferedMonthRange(
  monthStart: string,
  bufferDays: number
): { startDate: string; endDate: string } {
  const start = new Date(`${monthStart}T00:00:00.000Z`);
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
  const bufferedStart = new Date(start.getTime() - bufferDays * 24 * 60 * 60 * 1000);
  const bufferedEnd = new Date(end.getTime() + (bufferDays - 1) * 24 * 60 * 60 * 1000);

  return {
    startDate: bufferedStart.toISOString().slice(0, 10),
    endDate: bufferedEnd.toISOString().slice(0, 10)
  };
}

function getRecentDateRange(days: number): { startDate: string; endDate: string } {
  const end = new Date();
  const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);

  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10)
  };
}

function isReviewableRentCredit(transaction: BankTransaction): boolean {
  return (
    transaction.direction === "credit" &&
    transaction.amount >= MIN_RENT_CREDIT_REVIEW_AMOUNT
  );
}

function readPropertyPayload(formData: FormData) {
  const name = readText(formData, "name");
  const address = normalizePropertyAddress(readText(formData, "address"));

  if (!name) {
    throw new Error("Property name is required.");
  }

  if (!address) {
    throw new Error("Address is required.");
  }

  const now = new Date().toISOString();
  const purchasePrice = readMoney(formData, "purchasePrice");
  const county = readText(formData, "county") || null;
  const parcelNumber = readText(formData, "parcelNumber") || null;

  return {
    asset: {
      name,
      type: "real_estate",
      updated_at: now
    },
    property: {
      address,
      rental_status: readRentalStatus(formData),
      county,
      purchased_at: readOptionalDate(formData, "purchasedAt"),
      parcel_number: parcelNumber,
      purchase_price: purchasePrice,
      cash_invested: readMoney(formData, "cashInvested"),
      remaining_mortgage_balance: readMoney(formData, "remainingMortgageBalance"),
      monthly_rent: readMoney(formData, "monthlyRent"),
      monthly_mortgage: readMoney(formData, "monthlyMortgage"),
      building_cost: readMoney(formData, "buildingCost"),
      land_cost: readMoney(formData, "landCost"),
      total_depreciation: readMoney(formData, "totalDepreciation"),
      updated_at: now
    }
  };
}

interface PropertyValuationRow {
  address: string;
  current_market_value: string | number;
  purchase_price: string | number;
}

interface PropertyBankConnectionDetailRow extends PropertyBankConnectionRow {
  asset_id: string;
}

async function loadPropertyValuationInput(assetId: string): Promise<PropertyValuationRow> {
  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase
    .from("real_estate_properties")
    .select("address, current_market_value, purchase_price")
    .eq("asset_id", assetId)
    .single();

  if (error) {
    throw new Error(`Could not load valuation: ${error.message}`);
  }

  return data as PropertyValuationRow;
}

async function loadPropertyBankConnection({
  assetId,
  connectionId
}: {
  assetId: string;
  connectionId: string;
}): Promise<PropertyBankConnectionDetailRow | null> {
  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase
    .from("real_estate_bank_connections")
    .select(
      "id, asset_id, provider, access_token, account_id, account_name, account_type, account_subtype, institution_name, institution_id, last_four, provider_item_id, status, last_synced_at, raw_transactions_synced_start_date, raw_transactions_synced_end_date"
    )
    .eq("id", connectionId)
    .eq("asset_id", assetId)
    .single();

  if (error) {
    if (error.code === "PGRST116") {
      return null;
    }

    throw new Error(`Could not load bank connection: ${error.message}`);
  }

  return data as PropertyBankConnectionDetailRow;
}

async function hasRemainingPlaidItemConnections(
  connection: PropertyBankConnectionDetailRow
): Promise<boolean> {
  const supabase = createServerSupabaseClient();
  let query = supabase
    .from("real_estate_bank_connections")
    .select("id", { count: "exact", head: true })
    .eq("provider", "plaid")
    .neq("id", connection.id);

  if (connection.provider_item_id) {
    query = query.eq("provider_item_id", connection.provider_item_id);
  } else {
    query = query.eq("access_token", connection.access_token);
  }

  const { count, error } = await query;

  if (error) {
    throw new Error(`Could not check Plaid item usage: ${error.message}`);
  }

  return (count ?? 0) > 0;
}

async function loadPropertyPlaidBankConnections(
  assetId: string
): Promise<PropertyBankConnectionDetailRow[]> {
  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase
    .from("real_estate_bank_connections")
    .select(
      "id, asset_id, provider, access_token, account_id, account_name, account_type, account_subtype, institution_name, institution_id, last_four, provider_item_id, status, last_synced_at, raw_transactions_synced_start_date, raw_transactions_synced_end_date"
    )
    .eq("asset_id", assetId)
    .eq("provider", "plaid")
    .order("account_name", { ascending: true });

  if (error) {
    throw new Error(`Could not load Plaid bank connections: ${error.message}`);
  }

  return (data ?? []) as PropertyBankConnectionDetailRow[];
}

async function loadReusablePlaidBankConnections(): Promise<
  ReusablePlaidBankConnectionRow[]
> {
  const supabase = createServerSupabaseClient();
  const query = supabase
    .from("real_estate_bank_connections")
    .select(
      "id, asset_id, provider, access_token, account_id, account_name, account_type, account_subtype, institution_name, institution_id, last_four, provider_item_id, status",
      { count: "exact" }
    )
    .eq("provider", "plaid")
    .order("institution_name", { ascending: true })
    .order("account_name", { ascending: true })
    .order("id");
  return await readAllRows(query, "Could not load existing bank connections") as ReusablePlaidBankConnectionRow[];
}

async function loadReusablePlaidBankConnection(
  connectionId: string
): Promise<ReusablePlaidBankConnectionRow | null> {
  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase
    .from("real_estate_bank_connections")
    .select(
      "id, asset_id, provider, access_token, account_id, account_name, account_type, account_subtype, institution_name, institution_id, last_four, provider_item_id, status"
    )
    .eq("id", connectionId)
    .eq("provider", "plaid")
    .single();

  if (error) {
    if (error.code === "PGRST116") {
      return null;
    }

    throw new Error(`Could not load existing Plaid bank connection: ${error.message}`);
  }

  return data as ReusablePlaidBankConnectionRow;
}

function getPlaidItemGroupKey(
  connection: Pick<PropertyBankConnectionRow, "access_token" | "provider_item_id">
): string {
  return getPlaidItemConnectionKey(connection);
}

function normalizeBankConnectionFingerprintText(value: string | null | undefined): string {
  return (value ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function getPlaidAccountFingerprint(
  account: Pick<
    PlaidConnectionAccount,
    | "accountName"
    | "accountSubtype"
    | "accountType"
    | "institutionId"
    | "institutionName"
    | "lastFour"
  >
): string {
  return [
    normalizeBankConnectionFingerprintText(account.institutionId),
    normalizeBankConnectionFingerprintText(account.institutionName),
    normalizeBankConnectionFingerprintText(account.accountType),
    normalizeBankConnectionFingerprintText(account.accountSubtype),
    normalizeBankConnectionFingerprintText(account.lastFour),
    normalizeBankConnectionFingerprintText(account.accountName)
  ].join("|");
}

function getPlaidConnectionFingerprint(
  connection: Pick<
    PropertyBankConnectionDetailRow,
    | "account_name"
    | "account_subtype"
    | "account_type"
    | "institution_id"
    | "institution_name"
    | "last_four"
  >
): string {
  return [
    normalizeBankConnectionFingerprintText(connection.institution_id),
    normalizeBankConnectionFingerprintText(connection.institution_name),
    normalizeBankConnectionFingerprintText(connection.account_type),
    normalizeBankConnectionFingerprintText(connection.account_subtype),
    normalizeBankConnectionFingerprintText(connection.last_four),
    normalizeBankConnectionFingerprintText(connection.account_name)
  ].join("|");
}

function groupPlaidConnectionsByItem(
  connections: PropertyBankConnectionDetailRow[]
): PropertyBankConnectionDetailRow[][] {
  const groups = new Map<string, PropertyBankConnectionDetailRow[]>();

  connections.forEach((connection) => {
    const key = getPlaidItemGroupKey(connection);
    const group = groups.get(key) ?? [];

    group.push(connection);
    groups.set(key, group);
  });

  return Array.from(groups.values());
}

async function syncRecentPlaidTransactions({
  assetId,
  connections,
  endDate,
  startDate,
  syncedAt
}: {
  assetId: string;
  connections: PropertyBankConnectionDetailRow[];
  endDate: string;
  startDate: string;
  syncedAt: string;
}): Promise<{
  disconnectedItemKeys: string[];
  fetchedCount: number;
  syncedRawTransactions: number;
}> {
  void assetId;
  const syncResult = await syncPlaidRawBankTransactionsForConnections({
    connections,
    endDate,
    startDate,
    syncedAt
  });

  return {
    disconnectedItemKeys: syncResult.disconnectedItemKeys,
    fetchedCount: syncResult.fetchedCount,
    syncedRawTransactions: syncResult.fetchedCount
  };
}

async function savePropertyValuation(
  assetId: string,
  currentMarketValue: number,
  syncedAt: string,
  source: ValuationProvider
) {
  const supabase = createServerSupabaseClient();

  const { error: propertyError } = await supabase
    .from("real_estate_properties")
    .update({
      current_market_value: currentMarketValue,
      current_market_value_source: source,
      current_market_value_synced_at: syncedAt,
      updated_at: syncedAt
    })
    .eq("asset_id", assetId);

  if (propertyError) {
    throw new Error(`Could not save valuation: ${propertyError.message}`);
  }

  const { error: assetError } = await supabase
    .from("assets")
    .update({
      value: currentMarketValue,
      updated_at: syncedAt
    })
    .eq("id", assetId);

  if (assetError) {
    throw new Error(`Could not update asset value: ${assetError.message}`);
  }

  return currentMarketValue;
}

function readExpenseCategory(formData: FormData): RealEstateExpenseCategory {
  const category = readText(formData, "category") as RealEstateExpenseCategory;
  const supportedCategories: RealEstateExpenseCategory[] = [
    "taxes",
    "insurance",
    "maintenance",
    "hoa",
    "utilities",
    "other"
  ];

  if (!supportedCategories.includes(category)) {
    throw new Error("Choose a supported expense category.");
  }

  return category;
}

function readTransactionRuleTargetAmount(formData: FormData): number {
  const rawValue = readText(formData, "targetAmount");

  if (!rawValue) {
    throw new Error("Target amount is required.");
  }

  const value = Number(rawValue);

  if (!Number.isFinite(value) || value <= 0) {
    throw new Error("Target amount must be greater than zero.");
  }

  return Math.round(value * 100) / 100;
}

function readTransactionRuleAssignedAssetId(formData: FormData): string {
  const assetId = readText(formData, "assetId");

  if (!assetId || assetId === "all") {
    throw new Error("Assigned property is required.");
  }

  return assetId;
}

function readOptionalTransactionRuleName(formData: FormData): string | null {
  return readText(formData, "setTransactionName") || null;
}

export async function createRealEstateTransactionRule(
  _previousState: RealEstateActionState,
  formData: FormData
): Promise<RealEstateActionState> {
  await requireSiteAccess();
  void _previousState;

  try {
    const name = readText(formData, "name");
    const containsText = readText(formData, "containsText");
    const targetAmount = readTransactionRuleTargetAmount(formData);
    const category = readExpenseCategory(formData);
    const assignedAssetId = readTransactionRuleAssignedAssetId(formData);
    const setTransactionName = readOptionalTransactionRuleName(formData);

    if (!name) {
      return errorState("Rule name is required.");
    }

    if (!containsText) {
      return errorState("Transaction name text is required.");
    }

    const now = new Date().toISOString();
    const supabase = createServerSupabaseClient();
    const { error } = await supabase.from("real_estate_transaction_rules").insert({
      asset_id: assignedAssetId,
      name,
      contains_text: containsText,
      target_amount: targetAmount,
      set_transaction_name: setTransactionName,
      category,
      is_active: true,
      updated_at: now
    });

    if (error) {
      return errorState(`Could not create transaction rule: ${error.message}`);
    }

    revalidateTransactionRulesPages(assignedAssetId);
    return successState("Transaction rule created.");
  } catch (error) {
    return errorState(
      error instanceof Error ? error.message : "Could not create transaction rule."
    );
  }
}

export async function updateRealEstateTransactionRule(
  _previousState: RealEstateActionState,
  formData: FormData
): Promise<RealEstateActionState> {
  await requireSiteAccess();
  void _previousState;

  try {
    const ruleId = readText(formData, "ruleId");
    const name = readText(formData, "name");
    const containsText = readText(formData, "containsText");
    const targetAmount = readTransactionRuleTargetAmount(formData);
    const category = readExpenseCategory(formData);
    const assignedAssetId = readTransactionRuleAssignedAssetId(formData);
    const setTransactionName = readOptionalTransactionRuleName(formData);
    const isActive = readText(formData, "isActive") === "true";

    if (!ruleId) {
      return errorState("Missing transaction rule.");
    }

    if (!name) {
      return errorState("Rule name is required.");
    }

    if (!containsText) {
      return errorState("Transaction name text is required.");
    }

    const now = new Date().toISOString();
    const supabase = createServerSupabaseClient();
    const { data: existingRule, error: loadError } = await supabase
      .from("real_estate_transaction_rules")
      .select("asset_id")
      .eq("id", ruleId)
      .single();

    if (loadError) {
      return errorState(`Could not load transaction rule: ${loadError.message}`);
    }

    const previousAssetId = (existingRule as { asset_id: string | null }).asset_id;
    const { error } = await supabase
      .from("real_estate_transaction_rules")
      .update({
        asset_id: assignedAssetId,
        category,
        contains_text: containsText,
        is_active: isActive,
        name,
        set_transaction_name: setTransactionName,
        target_amount: targetAmount,
        updated_at: now
      })
      .eq("id", ruleId);

    if (error) {
      return errorState(`Could not update transaction rule: ${error.message}`);
    }

    revalidateTransactionRulesPages(previousAssetId);
    if (previousAssetId !== assignedAssetId) {
      revalidateTransactionRulesPages(assignedAssetId);
    }

    return successState("Transaction rule updated.");
  } catch (error) {
    return errorState(
      error instanceof Error ? error.message : "Could not update transaction rule."
    );
  }
}

export async function deactivateRealEstateTransactionRule(formData: FormData) {
  await requireSiteAccess();
  const ruleId = readText(formData, "ruleId");

  if (!ruleId) {
    throw new Error("Missing transaction rule.");
  }

  const now = new Date().toISOString();
  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase
    .from("real_estate_transaction_rules")
    .update({
      is_active: false,
      updated_at: now
    })
    .eq("id", ruleId)
    .select("asset_id")
    .single();

  if (error) {
    throw new Error(`Could not deactivate transaction rule: ${error.message}`);
  }

  revalidateTransactionRulesPages(data?.asset_id ?? null);
}

export async function reactivateRealEstateTransactionRule(formData: FormData) {
  await requireSiteAccess();
  const ruleId = readText(formData, "ruleId");

  if (!ruleId) {
    throw new Error("Missing transaction rule.");
  }

  const now = new Date().toISOString();
  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase
    .from("real_estate_transaction_rules")
    .update({
      is_active: true,
      updated_at: now
    })
    .eq("id", ruleId)
    .select("asset_id")
    .single();

  if (error) {
    throw new Error(`Could not reactivate transaction rule: ${error.message}`);
  }

  revalidateTransactionRulesPages(data?.asset_id ?? null);
}

export async function deleteRealEstateTransactionRule(formData: FormData) {
  await requireSiteAccess();
  const ruleId = readText(formData, "ruleId");

  if (!ruleId) {
    throw new Error("Missing transaction rule.");
  }

  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase
    .from("real_estate_transaction_rules")
    .delete()
    .eq("id", ruleId)
    .select("asset_id")
    .single();

  if (error) {
    throw new Error(`Could not delete transaction rule: ${error.message}`);
  }

  revalidateTransactionRulesPages(data?.asset_id ?? null);
}

export async function createRealEstateProperty(
  _previousState: RealEstateActionState,
  formData: FormData
): Promise<RealEstateActionState> {
  await requireSiteAccess();
  try {
    const payload = readPropertyPayload(formData);
    const supabase = createServerSupabaseClient();

    const { data: asset, error: assetError } = await supabase
      .from("assets")
      .insert({
        ...payload.asset,
        value: 0
      })
      .select("id")
      .single();

    if (assetError) {
      return errorState(`Could not create asset: ${assetError.message}`);
    }

    const { error: propertyError } = await supabase.from("real_estate_properties").insert({
      ...payload.property,
      current_market_value: 0,
      current_market_value_source: "manual",
      asset_id: asset.id
    });

    if (propertyError) {
      await supabase.from("assets").delete().eq("id", asset.id);
      return errorState(`Could not create property: ${propertyError.message}`);
    }

    revalidatePropertyPages(asset.id);
    return successState("Property added.");
  } catch (error) {
    return errorState(error instanceof Error ? error.message : "Could not create property.");
  }
}

export async function updateRealEstateProperty(
  assetId: string,
  _previousState: RealEstateActionState,
  formData: FormData
): Promise<RealEstateActionState> {
  await requireSiteAccess();
  try {
    const payload = readPropertyPayload(formData);
    const supabase = createServerSupabaseClient();

    const { error: assetError } = await supabase
      .from("assets")
      .update(payload.asset)
      .eq("id", assetId);

    if (assetError) {
      return errorState(`Could not update asset: ${assetError.message}`);
    }

    const { data: updatedProperty, error: propertyError } = await supabase
      .from("real_estate_properties")
      .update(payload.property)
      .eq("asset_id", assetId)
      .select("asset_id")
      .single();

    if (propertyError) {
      return errorState(`Could not update property: ${propertyError.message}`);
    }

    if (!updatedProperty) {
      return errorState("Could not update property: no matching property was found.");
    }

    revalidatePropertyPages(assetId);
    return successState("Property updated.");
  } catch (error) {
    return errorState(error instanceof Error ? error.message : "Could not update property.");
  }
}

export async function deleteRealEstateProperty(
  _previousState: RealEstateActionState,
  formData: FormData
) {
  await requireSiteAccess();
  const assetId = readText(formData, "assetId");

  if (!assetId) {
    return errorState("Missing property asset id.");
  }

  const supabase = createServerSupabaseClient();
  const connections = await supabase.from("real_estate_bank_connections")
    .select("id").eq("asset_id", assetId).limit(1);
  if (connections.error) {
    return errorState("Could not check bank connections. Try again.");
  }
  if (connections.data.length) {
    return errorState("Remove this property's bank connections before you delete it.");
  }

  const { error } = await supabase.from("assets").delete().eq("id", assetId).eq("type", "real_estate");
  if (error) {
    return errorState(`Could not delete property: ${error.message}`);
  }

  revalidatePropertyPages(assetId);
  redirect("/real-estate");
}

export async function updatePropertyLocation(
  assetId: string,
  _previousState: RealEstateActionState,
  formData: FormData
): Promise<RealEstateActionState> {
  await requireSiteAccess();
  try {
    const latitude = readCoordinate(formData, "latitude");
    const longitude = readCoordinate(formData, "longitude");

    if (latitude != null && (latitude < -90 || latitude > 90)) {
      throw new Error("Latitude must be between -90 and 90.");
    }

    if (longitude != null && (longitude < -180 || longitude > 180)) {
      throw new Error("Longitude must be between -180 and 180.");
    }

    const supabase = createServerSupabaseClient();
    const { data, error } = await supabase
      .from("real_estate_properties")
      .update({
        latitude,
        longitude,
        map_zoom: readMapZoom(formData),
        updated_at: new Date().toISOString()
      })
      .eq("asset_id", assetId)
      .select("asset_id, latitude, longitude, map_zoom")
      .single();

    if (error) {
      return errorState(`Could not update location: ${error.message}`);
    }

    if (!data) {
      return errorState("Could not update location: no matching property was found.");
    }

    revalidatePropertyPages(assetId);
    return successState("Location updated.");
  } catch (error) {
    return errorState(error instanceof Error ? error.message : "Could not update location.");
  }
}

export async function createPlaidLinkToken(assetId: string): Promise<PlaidLinkTokenState> {
  await requireSiteAccess();
  try {
    if (process.env.NEXT_PUBLIC_ALLOW_DIRECT_PLAID_LINK !== "1") {
      throw new Error("Direct account linking is disabled.");
    }

    const property = await getRealEstateAssetDetail(assetId);

    if (!property) {
      return {
        status: "error",
        message: "Could not create Plaid Link token: property was not found.",
        linkToken: null
      };
    }

    return {
      status: "success",
      message: "",
      linkToken: await createPlaidBankLinkToken(assetId)
    };
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Could not create Plaid Link token.",
      linkToken: null
    };
  }
}

export async function createPlaidReconnectLinkToken(
  assetId: string,
  connectionId: string
): Promise<PlaidLinkTokenState> {
  await requireSiteAccess();
  try {
    const connection = await loadPropertyBankConnection({ assetId, connectionId });

    if (!connection) {
      return {
        status: "error",
        message: "Could not reconnect bank account: no matching account was found.",
        linkToken: null
      };
    }

    if (connection.provider !== "plaid") {
      return {
        status: "error",
        message: "Only Plaid bank accounts can be reconnected.",
        linkToken: null
      };
    }

    if (connection.status === "active") {
      return {
        status: "error",
        message: "This bank account is already connected.",
        linkToken: null
      };
    }

    return {
      status: "success",
      message: "",
      linkToken: await createPlaidBankUpdateLinkToken({
        accessToken: connection.access_token,
        assetId
      })
    };
  } catch (error) {
    return {
      status: "error",
      message:
        error instanceof Error ? error.message : "Could not create Plaid reconnect token.",
      linkToken: null
    };
  }
}

export async function connectPlaidBank(
  assetId: string,
  publicToken: string,
  selectedAccountIds: string[] = []
): Promise<RealEstateActionState> {
  await requireSiteAccess();
  try {
    if (process.env.NEXT_PUBLIC_ALLOW_DIRECT_PLAID_LINK !== "1") {
      throw new Error("Direct account linking is disabled.");
    }

    const token = publicToken.trim();

    if (!token) {
      return errorState("Plaid public token is missing.");
    }

    const existingConnections = await loadReusablePlaidBankConnections();
    const supabase = createServerSupabaseClient();
    const exchangedToken = await exchangePlaidPublicToken(token);
    let accountCount: number;
    try {
      const accounts = await getPlaidConnectionAccounts({
        accessToken: exchangedToken.accessToken,
        itemId: exchangedToken.itemId,
        selectedAccountIds
      });
      const now = new Date().toISOString();
      const duplicate = accounts.some((account) =>
        existingConnections.some((connection) =>
          connection.provider_item_id !== exchangedToken.itemId &&
          (connection.account_id === account.accountId ||
            getPlaidConnectionFingerprint(connection) === getPlaidAccountFingerprint(account))
        )
      );
      if (duplicate) {
        throw new Error("This account matches an existing connection. Use Reconnect or link the existing account to this property.");
      }

      const rows = accounts.map((account) => ({
        asset_id: assetId,
        provider: "plaid",
        access_token: exchangedToken.accessToken,
        account_id: account.accountId,
        account_name: account.accountName,
        account_type: account.accountType,
        account_subtype: account.accountSubtype,
        institution_name: account.institutionName,
        institution_id: account.institutionId,
        last_four: account.lastFour,
        provider_item_id: account.providerItemId,
        status: "active",
        connected_at: now,
        updated_at: now
      }));
      const { error } = await supabase.from("real_estate_bank_connections").upsert(rows, {
        onConflict: "asset_id,provider,account_id"
      });
      if (error) {
        throw new Error(`Could not save Plaid connection: ${error.message}`);
      }
      accountCount = rows.length;
    } catch (error) {
      // A failed response can follow a successful database write.
      const usage = await supabase.from("real_estate_bank_connections")
        .select("id").eq("provider", "plaid").eq("provider_item_id", exchangedToken.itemId).limit(1);
      if (usage.error) {
        throw new Error(`Could not verify bank connection usage. Check Item ${exchangedToken.itemId} in Plaid before retrying.`);
      }
      if (!usage.data.length) {
        try {
          await removePlaidItem(exchangedToken.accessToken);
        } catch {
          throw new Error(`Could not remove the unused bank connection. Check Item ${exchangedToken.itemId} in Plaid before retrying.`);
        }
      }
      throw error;
    }

    revalidatePropertyPages(assetId);
    return successState(
      `${accountCount} bank ${accountCount === 1 ? "account" : "accounts"} connected.`
    );
  } catch (error) {
    return errorState(error instanceof Error ? error.message : "Could not connect bank.");
  }
}

export async function listLinkablePlaidBankConnections(
  assetId: string
): Promise<LinkablePlaidBankConnectionsState> {
  await requireSiteAccess();
  try {
    const connections = await loadReusablePlaidBankConnections();
    const options = getLinkablePlaidBankConnectionOptions({
      connections,
      targetAssetId: assetId
    });

    return {
      status: "success",
      message:
        options.length > 0
          ? `${options.length} existing bank ${options.length === 1 ? "account is" : "accounts are"} available.`
          : "No existing bank accounts are available to link.",
      connections: options
    };
  } catch (error) {
    return {
      status: "error",
      message:
        error instanceof Error ? error.message : "Could not load existing bank accounts.",
      connections: []
    };
  }
}

export async function linkExistingPlaidBankConnection(
  assetId: string,
  sourceConnectionId: string
): Promise<RealEstateActionState> {
  await requireSiteAccess();
  try {
    const sourceConnection = await loadReusablePlaidBankConnection(sourceConnectionId);

    if (!sourceConnection) {
      return errorState("Could not link existing bank account: no matching account was found.");
    }

    if (sourceConnection.status !== "active") {
      return errorState("Only connected bank accounts can be linked to another property.");
    }

    if (sourceConnection.asset_id === assetId) {
      return errorState("This bank account is already linked to this property.");
    }

    const targetConnections = await loadPropertyPlaidBankConnections(assetId);
    const sourceConnectionKey = getReusablePlaidConnectionKey(sourceConnection);
    const isAlreadyLinked = targetConnections.some(
      (connection) => getReusablePlaidConnectionKey(connection) === sourceConnectionKey
    );

    if (isAlreadyLinked) {
      return successState("This bank account is already linked to this property.");
    }

    const now = new Date().toISOString();
    const supabase = createServerSupabaseClient();
    const { data, error } = await supabase
      .from("real_estate_bank_connections")
      .upsert(
        {
          asset_id: assetId,
          provider: "plaid",
          access_token: sourceConnection.access_token,
          account_id: sourceConnection.account_id,
          account_name: sourceConnection.account_name,
          account_type: sourceConnection.account_type,
          account_subtype: sourceConnection.account_subtype,
          institution_name: sourceConnection.institution_name,
          institution_id: sourceConnection.institution_id,
          last_four: sourceConnection.last_four,
          provider_item_id: sourceConnection.provider_item_id,
          status: "active",
          connected_at: now,
          updated_at: now
        },
        {
          onConflict: "asset_id,provider,account_id"
        }
      )
      .select("id");

    if (error) {
      return errorState(`Could not link existing bank account: ${error.message}`);
    }

    if (!data || data.length === 0) {
      return errorState("Could not link existing bank account: no row was saved.");
    }

    revalidatePropertyPages(assetId);
    return successState("Existing bank account linked. This did not create a new Plaid Item.");
  } catch (error) {
    return errorState(
      error instanceof Error ? error.message : "Could not link existing bank account."
    );
  }
}

export async function completePlaidReconnect(
  assetId: string,
  connectionId: string
): Promise<RealEstateActionState> {
  await requireSiteAccess();
  try {
    const connection = await loadPropertyBankConnection({ assetId, connectionId });

    if (!connection) {
      return errorState("Could not reconnect bank account: no matching account was found.");
    }

    if (connection.provider !== "plaid") {
      return errorState("Only Plaid bank accounts can be reconnected.");
    }

    const supabase = createServerSupabaseClient();
    const updatePayload = {
      status: "active",
      updated_at: new Date().toISOString()
    };
    const query = supabase
      .from("real_estate_bank_connections")
      .update(updatePayload)
      .eq("provider", "plaid");

    const { error } = connection.provider_item_id
      ? await query.eq("provider_item_id", connection.provider_item_id)
      : await query.eq("access_token", connection.access_token);

    if (error) {
      return errorState(`Could not save reconnected account: ${error.message}`);
    }

    revalidatePropertyPages(assetId);
    return successState("Bank account reconnected.");
  } catch (error) {
    return errorState(error instanceof Error ? error.message : "Could not reconnect bank.");
  }
}

export async function checkAndSyncPlaidBankConnections(
  assetId: string,
  _previousState: RealEstateActionState,
  _formData: FormData
): Promise<RealEstateActionState> {
  await requireSiteAccess();
  void _previousState;
  void _formData;

  try {
    const connections = await loadPropertyPlaidBankConnections(assetId);

    if (connections.length === 0) {
      return successState("No bank accounts to check.");
    }

    const checkedAt = new Date().toISOString();
    const checkedAtDate = new Date(checkedAt);
    const { startDate, endDate } = getRecentDateRange(MANUAL_PLAID_SYNC_DAYS);
    const activeConnections: PropertyBankConnectionDetailRow[] = [];
    const skippedSharedAccountKeys = new Set<string>();
    let disconnectedCount = 0;

    for (const group of groupPlaidConnectionsByItem(connections)) {
      const primaryConnection = group[0];
      const uniqueAccountConnections = getUniquePlaidAccountConnections(group);
      const allAccountsRecentlySynced = uniqueAccountConnections.every((connection) =>
        hasRecentPlaidAccountRawSync({
          connection,
          cooldownMs: MANUAL_PLAID_SYNC_COOLDOWN_MS,
          endDate,
          now: checkedAtDate,
          startDate
        })
      );

      if (allAccountsRecentlySynced) {
        uniqueAccountConnections.forEach((connection) => {
          skippedSharedAccountKeys.add(getPlaidAccountConnectionKey(connection));
        });
        continue;
      }

      const health = await getPlaidItemHealth(primaryConnection.access_token);

      if (health.status === "disconnected") {
        await updatePlaidConnectionGroup({
          connection: primaryConnection,
          status: "disconnected",
          updatedAt: checkedAt
        });
        disconnectedCount += group.length;
        continue;
      }

      await updatePlaidConnectionGroup({
        connection: primaryConnection,
        status: "active",
        updatedAt: checkedAt
      });
      uniqueAccountConnections.forEach((connection) => {
        if (
          hasRecentPlaidAccountRawSync({
            connection,
            cooldownMs: MANUAL_PLAID_SYNC_COOLDOWN_MS,
            endDate,
            now: checkedAtDate,
            startDate
          })
        ) {
          skippedSharedAccountKeys.add(getPlaidAccountConnectionKey(connection));
          return;
        }

        activeConnections.push(connection);
      });
    }

    let fetchedCount = 0;
    let syncedRawTransactions = 0;

    if (activeConnections.length > 0) {
      const syncResult = await syncRecentPlaidTransactions({
        assetId,
        connections: activeConnections,
        endDate,
        startDate,
        syncedAt: checkedAt
      });

      fetchedCount = syncResult.fetchedCount;
      syncedRawTransactions = syncResult.syncedRawTransactions;
      const disconnectedItemKeys = new Set(syncResult.disconnectedItemKeys);
      const syncedActiveConnections = activeConnections.filter(
        (connection) => !disconnectedItemKeys.has(getPlaidItemGroupKey(connection))
      );
      disconnectedCount += groupPlaidConnectionsByItem(activeConnections)
        .filter((group) => disconnectedItemKeys.has(getPlaidItemGroupKey(group[0])))
        .reduce((count, group) => count + group.length, 0);
      syncedActiveConnections.forEach((connection) => {
        skippedSharedAccountKeys.delete(getPlaidAccountConnectionKey(connection));
      });
    }

    revalidatePropertyPages(assetId);
    return successState(
      [
        `${connections.length} bank ${connections.length === 1 ? "account" : "accounts"} checked.`,
        `${syncedRawTransactions} raw ${syncedRawTransactions === 1 ? "transaction" : "transactions"} synced.`,
        `${fetchedCount} posted ${fetchedCount === 1 ? "transaction" : "transactions"} scanned from the last ${MANUAL_PLAID_SYNC_DAYS} days.`,
        skippedSharedAccountKeys.size > 0
          ? `${skippedSharedAccountKeys.size} shared ${skippedSharedAccountKeys.size === 1 ? "account used" : "accounts used"} recent raw sync.`
          : "",
        "Closed monthly reviews were not changed.",
        disconnectedCount > 0
          ? `${disconnectedCount} ${disconnectedCount === 1 ? "account needs" : "accounts need"} reconnect.`
          : ""
      ]
        .filter(Boolean)
        .join(" ")
    );
  } catch (error) {
    return errorState(
      error instanceof Error ? error.message : "Could not check and sync bank accounts."
    );
  }
}

export async function removeBankConnection(
  assetId: string,
  _previousState: RealEstateActionState,
  formData: FormData
): Promise<RealEstateActionState> {
  await requireSiteAccess();
  void _previousState;

  try {
    const connectionId = readText(formData, "connectionId");

    if (!connectionId) {
      return errorState("Choose a bank connection to remove.");
    }

    const connection = await loadPropertyBankConnection({ assetId, connectionId });

    if (!connection) {
      return errorState("Could not remove bank connection: no matching account was found.");
    }

    if (connection.provider === "plaid") {
      const hasRemainingConnections = await hasRemainingPlaidItemConnections(connection);

      if (!hasRemainingConnections) {
        await removePlaidItem(connection.access_token);
      }
    }

    const supabase = createServerSupabaseClient();
    const { data, error } = await supabase
      .from("real_estate_bank_connections")
      .delete()
      .eq("id", connectionId)
      .eq("asset_id", assetId)
      .select("id, account_name");

    if (error) {
      return errorState(`Could not remove bank connection: ${error.message}`);
    }

    if (!data || data.length === 0) {
      return errorState("Could not remove bank connection: no matching account was found.");
    }

    revalidatePropertyPages(assetId);
    return successState("Bank connection removed.");
  } catch (error) {
    return errorState(
      error instanceof Error ? error.message : "Could not remove bank connection."
    );
  }
}

export async function previewRentTransactionMatches(
  assetId: string,
  _previousState: RentTransactionMatchState,
  formData: FormData
): Promise<RentTransactionMatchState> {
  await requireSiteAccess();
  void _previousState;

  try {
    const matchMonth = readMonthStart(formData, "matchMonth");

    if (await isMonthlyReviewClosed({ assetId, reviewMonth: matchMonth })) {
      return {
        status: "error",
        message: "Reopen this monthly review before finding rent income.",
        provider: "",
        matchMonth: matchMonth.slice(0, 7),
        matches: []
      };
    }

    const result = await runRentCreditsForReviewMonth({
      assetId,
      matchMonth
    });

    if (result.wroteLedgerRows) {
      result.affectedAssetIds.forEach((affectedAssetId) => {
        revalidatePropertyPages(affectedAssetId);
      });
    }

    if (result.skippedBankSync) {
      return {
        status: "success",
        message: "No bank connection. Connect account to review transactions.",
        provider: "",
        matchMonth: result.matchMonth,
        matches: []
      };
    }

    const messageParts = [
      result.autoMatchedCount > 0
        ? `${result.autoMatchedCount} rental income ${result.autoMatchedCount === 1 ? "credit was" : "credits were"} auto-recorded.`
        : "",
      result.pendingReviewCount > 0
        ? `${result.pendingReviewCount} credit ${result.pendingReviewCount === 1 ? "needs" : "need"} review.`
        : "",
      result.matches.length > 0 &&
      result.pendingReviewCount === 0 &&
      result.autoMatchedCount === 0
        ? "All reviewed credits are already classified."
        : "",
      result.matches.length === 0 ? "No credit transactions over $10 found." : ""
    ].filter(Boolean);

    return {
      status: "success",
      message: messageParts.join(" "),
      provider: result.provider,
      matchMonth: result.matchMonth,
      matches: result.matches
    };
  } catch (error) {
    return {
      status: "error",
      message:
        error instanceof Error ? error.message : "Could not preview rent transaction matches.",
      provider: "",
      matchMonth: "",
      matches: []
    };
  }
}

export async function classifyRentCreditTransaction(
  assetId: string,
  _previousState: RealEstateActionState,
  formData: FormData
): Promise<RealEstateActionState> {
  await requireSiteAccess();
  void _previousState;

  try {
    const transactionId = readText(formData, "transactionId");
    const connectionId = readText(formData, "connectionId");
    const rawBankTransactionId = readText(formData, "rawBankTransactionId");
    const recordedTransactionId = readText(formData, "recordedTransactionId");
    const matchMonth = readMonthStart(formData, "matchMonth");
    const classification = readText(formData, "classification");
    if (classification !== "rental_income" && classification !== "ignored") {
      return errorState("Choose whether this credit is rental income or not rental income.");
    }

    const requestedRentPeriodMonth = readText(formData, "rentPeriodMonth");
    const rentPeriodMonth = requestedRentPeriodMonth
      ? readMonthStart(formData, "rentPeriodMonth")
      : matchMonth;

    await assertMonthlyReviewIsOpen({ assetId, reviewMonth: matchMonth });

    if (rentPeriodMonth !== matchMonth) {
      await assertMonthlyReviewIsOpen({ assetId, reviewMonth: rentPeriodMonth });
    }

    if (
      !recordedTransactionId &&
      !rawBankTransactionId &&
      (!transactionId || !connectionId)
    ) {
      return errorState("Choose a credit to classify.");
    }

    if (recordedTransactionId) {
      const now = new Date().toISOString();
      const supabase = createServerSupabaseClient();
      const { data: existingTransaction, error: loadError } = await supabase
        .from("real_estate_property_transactions")
        .select(
          "asset_id, direction, posted_at, raw_bank_transaction_id, rent_period_month, description"
        )
        .eq("id", recordedTransactionId)
        .eq("asset_id", assetId)
        .eq("direction", "credit")
        .single();

      if (loadError) {
        return errorState(`Could not load rent credit: ${loadError.message}`);
      }

      await assertPropertyTransactionOwnerReviewIsOpen(
        existingTransaction as PropertyTransactionReviewOwnerRow
      );
      const existingTransactionRow = existingTransaction as
        PropertyTransactionReviewOwnerRow & {
          description: string | null;
          raw_bank_transaction_id: string | null;
        };

      if (existingTransactionRow.raw_bank_transaction_id) {
        await assertRawBankTransactionCanBeClassified({
          classification,
          rawBankTransactionId: existingTransactionRow.raw_bank_transaction_id,
          targetAssetId: assetId
        });
      }

      const { data, error } = await supabase
        .from("real_estate_property_transactions")
        .update({
          classification,
          category: null,
          rent_period_month: rentPeriodMonth,
          note: null,
          updated_at: now
        })
        .eq("id", recordedTransactionId)
        .eq("asset_id", assetId)
        .eq("direction", "credit")
        .select("id");

      if (error) {
        return errorState(getLedgerWriteErrorMessage("Could not save rent credit", error));
      }

      if (!data || data.length === 0) {
        return errorState("That credit transaction could not be found.");
      }

      const cleanupAffectedAssetIds =
        await ignoreOtherPendingRowsForClaimedRawTransaction({
          assetId,
          classification,
          description: existingTransactionRow.description,
          direction: "credit",
          rawBankTransactionId: existingTransactionRow.raw_bank_transaction_id,
          updatedAt: now
        });

      revalidatePropertyPages(assetId);
      cleanupAffectedAssetIds.forEach((affectedAssetId) => {
        revalidatePropertyPages(affectedAssetId);
      });
      return successState(
        classification === "rental_income"
          ? "Rental income recorded."
          : "Credit marked as not rental income."
      );
    }

    if (rawBankTransactionId) {
      await assertRawBankTransactionCanBeClassified({
        classification,
        rawBankTransactionId,
        targetAssetId: assetId
      });
    }

    let provider: BankTransactionProviderName = "plaid";
    let matchedTransaction = rawBankTransactionId
      ? await loadRawBankTransaction(rawBankTransactionId)
      : null;

    if (!matchedTransaction) {
      const { startDate, endDate } = getBufferedMonthRange(
        matchMonth,
        RENT_TRANSACTION_SEARCH_BUFFER_DAYS
      );
      const result = await fetchPropertyConnectedBankTransactions({
        assetId,
        startDate,
        endDate
      });

      if (!result) {
        return errorState("No bank connection. Connect account to review transactions.");
      }

      provider = result.provider;
      matchedTransaction =
        result.transactions.find(
          (transaction) =>
            transaction.id === transactionId &&
            transaction.connectionId === connectionId &&
            isReviewableRentCredit(transaction)
        ) ?? null;
    }

    if (!matchedTransaction) {
      return errorState("That credit transaction could not be found.");
    }

    const now = new Date().toISOString();
    await upsertPropertyTransactionLedgerRows(
      [
        buildPropertyTransactionLedgerRow({
          assetId,
          category: null,
          classification,
          note: null,
          provider,
          rentPeriodMonth,
          transaction: matchedTransaction,
          updatedAt: now
        })
      ],
      "Could not save rent credit"
    );

    const cleanupAffectedAssetIds =
      await ignoreOtherPendingRowsForClaimedRawTransaction({
        assetId,
        classification,
        description: matchedTransaction.description,
        direction: "credit",
        rawBankTransactionId: matchedTransaction.rawBankTransactionId,
        updatedAt: now
      });

    revalidatePropertyPages(assetId);
    cleanupAffectedAssetIds.forEach((affectedAssetId) => {
      revalidatePropertyPages(affectedAssetId);
    });
    return successState(
      classification === "rental_income"
        ? "Rental income recorded."
        : "Credit marked as not rental income."
    );
  } catch (error) {
    return errorState(
      error instanceof Error ? error.message : "Could not classify rent credit."
    );
  }
}

export async function previewExpenseTransactions(
  assetId: string,
  _previousState: ExpenseTransactionPreviewState,
  formData: FormData
): Promise<ExpenseTransactionPreviewState> {
  await requireSiteAccess();
  void _previousState;

  try {
    const reviewMonth = readMonthStart(formData, "reviewMonth");

    if (await isMonthlyReviewClosed({ assetId, reviewMonth })) {
      return {
        status: "error",
        message: "Reopen this monthly review before finding transactions.",
        provider: "",
        reviewMonth: reviewMonth.slice(0, 7),
        transactions: []
      };
    }

    const result = await runExpenseTransactionsForReviewMonth({
      assetId,
      reviewMonth
    });

    if (result.wroteLedgerRows) {
      result.affectedAssetIds.forEach((affectedAssetId) => {
        revalidatePropertyPages(affectedAssetId);
      });
    }

    if (result.skippedBankSync) {
      return {
        status: "success",
        message: "No bank connection. Connect account to review transactions.",
        provider: "",
        reviewMonth: result.reviewMonth,
        transactions: []
      };
    }

    return {
      status: "success",
      message:
        result.transactions.length > 0
          ? `${result.transactions.length} expense ${result.transactions.length === 1 ? "transaction" : "transactions"} found.`
          : "No unclassified expense transactions found.",
      provider: result.provider,
      reviewMonth: result.reviewMonth,
      transactions: result.transactions
    };
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Could not preview expenses.",
      provider: "",
      reviewMonth: "",
      transactions: []
    };
  }
}

function readTransactionClassification(formData: FormData): RealEstateTransactionClassification {
  const classification = readText(
    formData,
    "classification"
  ) as RealEstateTransactionClassification;

  if (classification !== "expense" && classification !== "ignored") {
    throw new Error("Choose whether this transaction is an expense or ignored.");
  }

  return classification;
}

interface BulkExpenseTransactionInput {
  connectionId: string;
  rawBankTransactionId: string;
  recordedTransactionId: string;
  transactionId: string;
}

function readBulkExpenseTransactionInputs(
  formData: FormData
): BulkExpenseTransactionInput[] {
  const seenKeys = new Set<string>();

  return formData
    .getAll("transactions")
    .map((value) => {
      if (typeof value !== "string") {
        return null;
      }

      try {
        const parsed = JSON.parse(value) as Partial<BulkExpenseTransactionInput>;

        return {
          connectionId: typeof parsed.connectionId === "string" ? parsed.connectionId : "",
          rawBankTransactionId:
            typeof parsed.rawBankTransactionId === "string"
              ? parsed.rawBankTransactionId
              : "",
          recordedTransactionId:
            typeof parsed.recordedTransactionId === "string"
              ? parsed.recordedTransactionId
              : "",
          transactionId: typeof parsed.transactionId === "string" ? parsed.transactionId : ""
        };
      } catch {
        return null;
      }
    })
    .filter((input): input is BulkExpenseTransactionInput => {
      if (!input) {
        return false;
      }

      const key =
        input.recordedTransactionId ||
        input.rawBankTransactionId ||
        `${input.connectionId}:${input.transactionId}`;

      if (!key || seenKeys.has(key)) {
        return false;
      }

      seenKeys.add(key);
      return true;
    });
}

function isDebitTransactionInReviewMonth(
  transaction: Pick<BankTransaction, "direction" | "postedAt">,
  reviewMonth: string
): boolean {
  return (
    transaction.direction === "debit" &&
    transaction.postedAt.slice(0, 7) === reviewMonth.slice(0, 7)
  );
}

export async function classifyPropertyTransaction(
  assetId: string,
  _previousState: RealEstateActionState,
  formData: FormData
): Promise<RealEstateActionState> {
  await requireSiteAccess();
  void _previousState;

  try {
    const transactionId = readText(formData, "transactionId");
    const connectionId = readText(formData, "connectionId");
    const rawBankTransactionId = readText(formData, "rawBankTransactionId");
    const recordedTransactionId = readText(formData, "recordedTransactionId");
    const reviewMonth = readMonthStart(formData, "reviewMonth");
    const classification = readTransactionClassification(formData);
    const targetAssetId = classification === "expense"
      ? readText(formData, "targetAssetId") || assetId
      : assetId;
    const category = classification === "expense" ? readExpenseCategory(formData) : null;
    const note = readText(formData, "note") || null;

    await assertMonthlyReviewIsOpen({ assetId, reviewMonth });

    if (targetAssetId !== assetId && category) {
      let rawId = rawBankTransactionId;
      if (!recordedTransactionId && !rawId && transactionId && connectionId) {
        const result = await fetchPropertyConnectedBankTransactions({
          assetId, ...getMonthRange(reviewMonth)
        });
        rawId = result?.transactions.find((item) =>
          item.id === transactionId && item.connectionId === connectionId
        )?.rawBankTransactionId ?? "";
      }
      const affected = await assignPropertyExpense({
        assetId, targetAssetId, reviewMonth, rawBankTransactionId: rawId,
        recordedTransactionId, category, note, description: null
      });
      affected.forEach((id) => revalidatePropertyPages(id));
      return successState("Expense recorded.");
    }

    if (
      !recordedTransactionId &&
      !rawBankTransactionId &&
      (!transactionId || !connectionId)
    ) {
      return errorState("Choose a transaction to classify.");
    }

    if (recordedTransactionId) {
      const now = new Date().toISOString();
      const supabase = createServerSupabaseClient();
      const { data: existingTransaction, error: loadError } = await supabase
        .from("real_estate_property_transactions")
        .select(
          "asset_id, direction, posted_at, raw_bank_transaction_id, rent_period_month, description"
        )
        .eq("id", recordedTransactionId)
        .eq("asset_id", assetId)
        .eq("direction", "debit")
        .single();

      if (loadError) {
        return errorState(`Could not load transaction: ${loadError.message}`);
      }

      const existingTransactionRow = existingTransaction as
        PropertyTransactionReviewOwnerRow & {
          description: string | null;
          raw_bank_transaction_id: string | null;
        };
      if (getPropertyTransactionReviewMonth(existingTransactionRow) !== reviewMonth) {
        return errorState("Select a debit posted in the review month.");
      }

      if (existingTransactionRow.raw_bank_transaction_id) {
        await assertRawBankTransactionCanBeClassified({
          classification,
          rawBankTransactionId: existingTransactionRow.raw_bank_transaction_id,
          targetAssetId
        });
      }

      const { data, error } = await supabase
        .from("real_estate_property_transactions")
        .update({
          category,
          classification,
          note,
          updated_at: now
        })
        .eq("id", recordedTransactionId)
        .eq("asset_id", assetId)
        .eq("direction", "debit")
        .select("id");

      if (error) {
        return errorState(getLedgerWriteErrorMessage("Could not save transaction", error));
      }

      if (!data || data.length === 0) {
        return errorState("That expense transaction could not be found.");
      }

      const cleanupAffectedAssetIds =
        await ignoreOtherPendingRowsForClaimedRawTransaction({
          assetId: targetAssetId,
          classification,
          description: existingTransactionRow.description,
          direction: "debit",
          rawBankTransactionId: existingTransactionRow.raw_bank_transaction_id,
          updatedAt: now
        });

      revalidatePropertyPages(assetId);
      cleanupAffectedAssetIds.forEach((affectedAssetId) => {
        revalidatePropertyPages(affectedAssetId);
      });
      return successState(
        classification === "expense" ? "Expense recorded." : "Transaction ignored."
      );
    }

    if (rawBankTransactionId) {
      await assertRawBankTransactionCanBeClassified({
        classification,
        rawBankTransactionId,
        targetAssetId
      });
    }

    let provider: BankTransactionProviderName = "plaid";
    let transaction = rawBankTransactionId
      ? await loadRawBankTransaction(rawBankTransactionId)
      : null;

    if (!transaction) {
      const { startDate, endDate } = getMonthRange(reviewMonth);
      const result = await fetchPropertyConnectedBankTransactions({
        assetId,
        startDate,
        endDate
      });

      if (!result) {
        return errorState("No bank connection. Connect account to review transactions.");
      }

      provider = result.provider;
      transaction =
        result.transactions.find(
          (item) => item.id === transactionId && item.connectionId === connectionId
        ) ?? null;
    }

    if (!transaction || !isDebitTransactionInReviewMonth(transaction, reviewMonth)) {
      return errorState("That expense transaction could not be found.");
    }

    const now = new Date().toISOString();
    await upsertPropertyTransactionLedgerRows(
      [
        buildPropertyTransactionLedgerRow({
          assetId: targetAssetId,
          category,
          classification,
          note,
          provider,
          rentPeriodMonth: null,
          transaction,
          updatedAt: now
        })
      ],
      "Could not save transaction"
    );

    const cleanupAffectedAssetIds =
      await ignoreOtherPendingRowsForClaimedRawTransaction({
        assetId: targetAssetId,
        classification,
        description: transaction.description,
        direction: "debit",
        rawBankTransactionId: transaction.rawBankTransactionId,
        updatedAt: now
      });

    revalidatePropertyPages(assetId);
    cleanupAffectedAssetIds.forEach((affectedAssetId) => {
      revalidatePropertyPages(affectedAssetId);
    });
    return successState(
      classification === "expense" ? "Expense recorded." : "Transaction ignored."
    );
  } catch (error) {
    return errorState(error instanceof Error ? error.message : "Could not classify transaction.");
  }
}

export async function bulkClassifyPropertyTransactions(
  assetId: string,
  _previousState: RealEstateActionState,
  formData: FormData
): Promise<RealEstateActionState> {
  await requireSiteAccess();
  void _previousState;

  try {
    const reviewMonth = readMonthStart(formData, "reviewMonth");
    const classification = readTransactionClassification(formData);

    if (classification !== "ignored") {
      return errorState("Bulk edit only supports ignoring selected transactions.");
    }

    const inputs = readBulkExpenseTransactionInputs(formData);

    if (inputs.length === 0) {
      return errorState("Choose at least one transaction to ignore.");
    }

    await assertMonthlyReviewIsOpen({ assetId, reviewMonth });

    const now = new Date().toISOString();
    const supabase = createServerSupabaseClient();
    const ledgerRows: PropertyTransactionLedgerUpsertRow[] = [];
    const { startDate, endDate } = getMonthRange(reviewMonth);
    let fetchedResult:
      | {
          provider: BankTransactionProviderName;
          transactions: BankTransaction[];
        }
      | null
      | undefined;
    let processedCount = 0;

    async function getFetchedTransactions() {
      if (fetchedResult !== undefined) {
        return fetchedResult;
      }

      fetchedResult = await fetchPropertyConnectedBankTransactions({
        assetId,
        startDate,
        endDate
      });
      return fetchedResult;
    }

    for (const input of inputs) {
      if (input.recordedTransactionId) {
        const { data: existingTransaction, error: loadError } = await supabase
          .from("real_estate_property_transactions")
          .select("asset_id, direction, posted_at, rent_period_month")
          .eq("id", input.recordedTransactionId)
          .eq("asset_id", assetId)
          .eq("direction", "debit")
          .maybeSingle();

        if (loadError) {
          return errorState(`Could not load transaction: ${loadError.message}`);
        }

        if (!existingTransaction) {
          continue;
        }

        const existingTransactionRow =
          existingTransaction as PropertyTransactionReviewOwnerRow;

        if (getPropertyTransactionReviewMonth(existingTransactionRow) !== reviewMonth) {
          continue;
        }

        await assertPropertyTransactionOwnerReviewIsOpen(existingTransactionRow);

        const { data, error } = await supabase
          .from("real_estate_property_transactions")
          .update({
            category: null,
            classification: "ignored",
            note: null,
            updated_at: now
          })
          .eq("id", input.recordedTransactionId)
          .eq("asset_id", assetId)
          .eq("direction", "debit")
          .select("id");

        if (error) {
          return errorState(`Could not ignore transaction: ${error.message}`);
        }

        if (data && data.length > 0) {
          processedCount += 1;
        }

        continue;
      }

      let transaction = input.rawBankTransactionId
        ? await loadRawBankTransaction(input.rawBankTransactionId)
        : null;
      let provider: BankTransactionProviderName = "plaid";

      if (!transaction && input.transactionId && input.connectionId) {
        const result = await getFetchedTransactions();

        if (!result) {
          continue;
        }

        provider = result.provider;
        transaction =
          result.transactions.find(
            (item) =>
              item.id === input.transactionId &&
              item.connectionId === input.connectionId
          ) ?? null;
      }

      if (!transaction || !isDebitTransactionInReviewMonth(transaction, reviewMonth)) {
        continue;
      }

      if (transaction.rawBankTransactionId) {
        await assertRawBankTransactionCanBeClassified({
          classification: "ignored",
          rawBankTransactionId: transaction.rawBankTransactionId,
          targetAssetId: assetId
        });
      }

      ledgerRows.push(
        buildPropertyTransactionLedgerRow({
          assetId,
          category: null,
          classification: "ignored",
          note: null,
          provider,
          rentPeriodMonth: null,
          transaction,
          updatedAt: now
        })
      );
    }

    if (ledgerRows.length > 0) {
      await upsertPropertyTransactionLedgerRows(
        ledgerRows,
        "Could not ignore selected transactions"
      );
      processedCount += ledgerRows.length;
    }

    if (processedCount === 0) {
      return errorState("No selected expense transactions could be ignored.");
    }

    revalidatePropertyPages(assetId);
    return successState(
      `Ignored ${processedCount} ${processedCount === 1 ? "transaction" : "transactions"}.`
    );
  } catch (error) {
    return errorState(
      error instanceof Error ? error.message : "Could not ignore selected transactions."
    );
  }
}

export async function closeMonthlyReview(
  assetId: string,
  _previousState: RealEstateActionState,
  formData: FormData
): Promise<RealEstateActionState> {
  await requireSiteAccess();
  void _previousState;

  try {
    const reviewMonth = readMonthStart(formData, "reviewMonth");
    const note = readText(formData, "note") || null;
    const result = await closeRealEstateMonthlyReview({
      assetId,
      note,
      reviewMonth
    });

    if (result.wroteLedgerRows || result.status === "closed") {
      result.affectedAssetIds.forEach((affectedAssetId) => {
        revalidatePropertyPages(affectedAssetId);
      });
    }

    if (result.status === "blocked") {
      return errorState(result.message);
    }

    return successState(result.message);
  } catch (error) {
    return errorState(error instanceof Error ? error.message : "Could not close month.");
  }
}

export async function reopenMonthlyReview(
  assetId: string,
  _previousState: RealEstateActionState,
  formData: FormData
): Promise<RealEstateActionState> {
  await requireSiteAccess();
  void _previousState;

  try {
    const reviewMonth = readMonthStart(formData, "reviewMonth");
    const property = await getRealEstateAssetDetail(assetId);

    if (!property) {
      return errorState("Could not reopen month: property was not found.");
    }

    const assessment = getMonthlyReviewAssessment(property, reviewMonth);
    const now = new Date().toISOString();
    const supabase = createServerSupabaseClient();
    const { data, error } = await supabase
      .from("real_estate_monthly_reviews")
      .update({
        closed_at: null,
        updated_at: now
      })
      .eq("asset_id", assetId)
      .eq("review_month", assessment.reviewMonthDate)
      .select("id");

    if (error) {
      return errorState(`Could not reopen month: ${error.message}`);
    }

    if (!data || data.length === 0) {
      const { error: insertError } = await supabase
        .from("real_estate_monthly_reviews")
        .insert({
          asset_id: assetId,
          review_month: assessment.reviewMonthDate,
          closed_at: null,
          note: null,
          updated_at: now
        });

      if (insertError) {
        return errorState(`Could not reopen month: ${insertError.message}`);
      }
    }

    revalidatePropertyPages(assetId);
    return successState("");
  } catch (error) {
    return errorState(error instanceof Error ? error.message : "Could not reopen month.");
  }
}

export async function syncPropertyValuation(
  assetId: string,
  _previousState: RealEstateActionState,
  _formData: FormData
): Promise<RealEstateActionState> {
  await requireSiteAccess();
  void _previousState;
  void _formData;

  try {
    const usageStatus = await getPropertyValuationUsageStatus();

    if (
      usageStatus.isLiveProvider &&
      (!usageStatus.isTrackingAvailable || usageStatus.isLimitReached)
    ) {
      return errorState(
        usageStatus.message ??
          `Monthly live valuation limit reached (${usageStatus.used}/${usageStatus.limit}).`
      );
    }

    const property = await loadPropertyValuationInput(assetId);
    const address = normalizePropertyAddress(property.address);

    if (!address) {
      return errorState("Address is required before syncing property value.");
    }

    const valuation = await fetchPropertyValuation({
      assetId,
      address,
      purchasePrice: Number(property.purchase_price),
      currentMarketValue: Number(property.current_market_value)
    });

    if (valuation.source === "provider") {
      await recordPropertyValuationUsage(assetId, valuation.syncedAt);
    }

    await savePropertyValuation(assetId, valuation.value, valuation.syncedAt, valuation.source);
    const supabase = createServerSupabaseClient();

    const { error: snapshotError } = await supabase.from("real_estate_metric_snapshots").upsert(
      {
        asset_id: assetId,
        metric_type: "current_market_value",
        value: valuation.value,
        recorded_at: valuation.syncedAt.slice(0, 10),
        source: valuation.source,
        note: valuation.note
      },
      {
        onConflict: "asset_id,metric_type,recorded_at"
      }
    );

    if (snapshotError) {
      return errorState(`Property value synced, but snapshot failed: ${snapshotError.message}`);
    }

    revalidatePropertyPages(assetId);
    return successState(
      valuation.source === "mock"
        ? "Mock property value synced. Choose a valuation provider for live data."
        : "Property value synced."
    );
  } catch (error) {
    return errorState(error instanceof Error ? error.message : "Could not sync property value.");
  }
}

function getPhotoFile(formData: FormData): File {
  const file = formData.get("photo");

  if (!(file instanceof File) || file.size === 0) {
    throw new Error("Choose a photo to upload.");
  }

  if (!ALLOWED_PHOTO_TYPES.has(file.type)) {
    throw new Error("Photo must be JPEG, PNG, WebP, or GIF.");
  }

  if (file.size > MAX_PHOTO_SIZE) {
    throw new Error("Photo must be 10 MB or smaller.");
  }

  return file;
}

function getSafeFileName(fileName: string): string {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "jpg";
  return `${randomUUID()}.${extension.replace(/[^a-z0-9]/g, "") || "jpg"}`;
}

export async function uploadPropertyPhoto(
  assetId: string,
  _previousState: RealEstateActionState,
  formData: FormData
): Promise<RealEstateActionState> {
  await requireSiteAccess();
  try {
    const file = getPhotoFile(formData);
    const storagePath = `${assetId}/${getSafeFileName(file.name)}`;
    const supabase = createServerSupabaseClient();
    const { data: property, error: loadError } = await supabase
      .from("real_estate_properties")
      .select("cover_photo_storage_path")
      .eq("asset_id", assetId)
      .single();

    if (loadError) {
      return errorState(`Could not load property: ${loadError.message}`);
    }

    const previousStoragePath =
      (property as { cover_photo_storage_path: string | null } | null)
        ?.cover_photo_storage_path ?? null;

    const { error: uploadError } = await supabase.storage
      .from(PROPERTY_PHOTO_BUCKET)
      .upload(storagePath, file, {
        contentType: file.type,
        upsert: false
      });

    if (uploadError) {
      return errorState(`Could not upload photo: ${uploadError.message}`);
    }

    const { error: updateError } = await supabase
      .from("real_estate_properties")
      .update({
        cover_photo_storage_path: storagePath,
        updated_at: new Date().toISOString()
      })
      .eq("asset_id", assetId);

    if (updateError) {
      await supabase.storage.from(PROPERTY_PHOTO_BUCKET).remove([storagePath]);
      return errorState(`Could not save cover photo: ${updateError.message}`);
    }

    if (previousStoragePath && previousStoragePath !== storagePath) {
      await supabase.storage.from(PROPERTY_PHOTO_BUCKET).remove([previousStoragePath]);
    }

    revalidatePropertyPages(assetId);
    return successState("Cover photo updated.");
  } catch (error) {
    return errorState(error instanceof Error ? error.message : "Could not upload cover photo.");
  }
}

function readMetricType(formData: FormData): RealEstateMetricType {
  const metricType = readText(formData, "metricType") as RealEstateMetricType;

  if (!Object.keys(snapshotMetricLabels).includes(metricType)) {
    throw new Error("Choose a supported metric.");
  }

  return metricType;
}

export async function addMetricSnapshot(
  assetId: string,
  _previousState: RealEstateActionState,
  formData: FormData
): Promise<RealEstateActionState> {
  await requireSiteAccess();
  try {
    const metricType = readMetricType(formData);
    const recordedAt = readText(formData, "recordedAt");
    const note = readText(formData, "note") || null;

    if (!recordedAt) {
      throw new Error("Snapshot date is required.");
    }

    const supabase = createServerSupabaseClient();
    const { error } = await supabase.from("real_estate_metric_snapshots").upsert(
      {
        asset_id: assetId,
        metric_type: metricType,
        value: readMoney(formData, "value"),
        recorded_at: recordedAt,
        source: "manual",
        note
      },
      {
        onConflict: "asset_id,metric_type,recorded_at"
      }
    );

    if (error) {
      return errorState(`Could not save snapshot: ${error.message}`);
    }

    revalidatePropertyPages(assetId);
    return successState("Snapshot saved.");
  } catch (error) {
    return errorState(error instanceof Error ? error.message : "Could not save snapshot.");
  }
}

export async function deleteMetricSnapshot(formData: FormData) {
  await requireSiteAccess();
  const assetId = readText(formData, "assetId");
  const snapshotId = readText(formData, "snapshotId");

  if (!assetId || !snapshotId) {
    throw new Error("Missing snapshot information.");
  }

  const supabase = createServerSupabaseClient();
  const { error } = await supabase
    .from("real_estate_metric_snapshots")
    .delete()
    .eq("id", snapshotId);

  if (error) {
    throw new Error(`Could not delete snapshot: ${error.message}`);
  }

  revalidatePropertyPages(assetId);
}

export async function unclassifyPropertyTransaction(formData: FormData) {
  await requireSiteAccess();
  const assetId = readText(formData, "assetId");
  const transactionId = readText(formData, "transactionId");

  if (!assetId || !transactionId) {
    throw new Error("Missing transaction information.");
  }

  const supabase = createServerSupabaseClient();
  const { data: transaction, error: loadError } = await supabase
    .from("real_estate_property_transactions")
    .select("id, direction, posted_at, rent_period_month")
    .eq("asset_id", assetId)
    .eq("id", transactionId)
    .single();

  if (loadError) {
    throw new Error(`Could not load transaction: ${loadError.message}`);
  }

  await assertMonthlyReviewIsOpen({
    assetId,
    reviewMonth: getPropertyTransactionReviewMonth(transaction)
  });

  const { error } = await supabase
    .from("real_estate_property_transactions")
    .update({
      category: null,
      classification: null,
      note: null,
      updated_at: new Date().toISOString()
    })
    .eq("asset_id", assetId)
    .eq("id", transactionId);

  if (error) {
    throw new Error(`Could not update transaction: ${error.message}`);
  }

  revalidatePropertyPages(assetId);
}

export async function deletePropertyTransaction(formData: FormData) {
  await requireSiteAccess();
  const assetId = readText(formData, "assetId");
  const transactionId = readText(formData, "transactionId");

  if (!assetId || !transactionId) {
    throw new Error("Missing transaction information.");
  }

  const supabase = createServerSupabaseClient();
  const { error } = await supabase
    .from("real_estate_property_transactions")
    .delete()
    .eq("asset_id", assetId)
    .eq("id", transactionId);

  if (error) {
    throw new Error(`Could not delete transaction: ${error.message}`);
  }

  revalidatePropertyPages(assetId);
}
