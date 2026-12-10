import { cache } from "react";
import { createServerSupabaseClient, readAllRows } from "@/lib/supabase/server";
import {
  getE2EPortfolioScene,
  getE2ERealEstateAssetDetail,
  getE2ERealEstateAssets,
  getE2ERealEstateAssetsWithCoverPhoto,
  getE2ERealEstateTransactionRules,
  isAssetBoardE2EFixtureMode
} from "@/lib/e2e-fixtures";
import { getSignedPropertyPhotoUrls } from "@/lib/property-photos";
import { getPortfolioScene, type PortfolioScene } from "@/lib/portfolio-scenes";
import { getDefaultPortfolioAnnualReportYear, getPortfolioAnnualReportYears } from "@/lib/real-estate-annual-quality";
import { BANK_CONNECTION_PUBLIC_COLUMNS, type BankConnectionPublicRow } from "@/lib/real-estate-bank-connections";
import { getExpenseTransactionsForMonth } from "@/lib/real-estate-expenses";
import { getCurrentMonth, getMonthRange } from "@/lib/months";
import { getTransactionReviewMonth } from "@/lib/real-estate-monthly-review";
import { normalizeTransactionNote } from "@/lib/real-estate-transaction-notes";
import type {
  RealEstateAsset,
  RealEstateBankConnection,
  RealEstateAssetDetail,
  RealEstateCoverPhoto,
  RealEstateExpenseCategory,
  RealEstateMetricSnapshot,
  RealEstateMetricType,
  RealEstateMonthlyReview,
  RealEstatePropertyTransaction,
  RealEstateRentalStatus,
  RealEstateSource,
  RealEstateTransactionRule
} from "@/types/wealth";

interface AssetRow {
  id: string;
  name: string;
  type: string;
  value: string | number;
}

interface RealEstatePropertyRow {
  asset_id: string;
  address: string;
  rental_status: RealEstateRentalStatus;
  cover_photo_storage_path: string | null;
  latitude: string | number | null;
  longitude: string | number | null;
  map_zoom: number | null;
  current_market_value_synced_at: string | null;
  county: string | null;
  purchased_at: string | null;
  parcel_number: string | null;
  purchase_price: string | number;
  cash_invested: string | number;
  current_market_value: string | number;
  remaining_mortgage_balance: string | number;
  monthly_rent: string | number;
  monthly_mortgage: string | number;
  building_cost: string | number;
  land_cost: string | number;
  total_depreciation: string | number;
  rent_match_tolerance: string | number;
  asset: AssetRow | AssetRow[] | null;
}

interface RealEstateMetricSnapshotRow {
  id: string;
  asset_id: string;
  metric_type: RealEstateMetricType;
  value: string | number;
  recorded_at: string;
  source: RealEstateSource;
  note: string | null;
}

interface RealEstatePropertyTransactionRow {
  id: string;
  asset_id: string;
  raw_bank_transaction_id: string | null;
  bank_connection_id: string | null;
  provider: "mock" | "plaid";
  provider_transaction_id: string;
  account_id: string;
  account_name: string;
  posted_at: string;
  description: string;
  original_description: string | null;
  memo: string | null;
  amount: string | number;
  direction: "credit" | "debit";
  classification: "expense" | "rental_income" | "ignored" | null;
  category: RealEstateExpenseCategory | null;
  rent_period_month: string | null;
  note: string | null;
}

interface RealEstateTransactionRuleRow {
  id: string;
  asset_id: string | null;
  name: string;
  contains_text: string;
  target_amount: string | number;
  set_transaction_name: string | null;
  category: RealEstateExpenseCategory;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface RealEstateMonthlyReviewRow {
  id: string;
  asset_id: string;
  review_month: string;
  closed_at: string | null;
  note: string | null;
}

function toNumber(value: string | number): number {
  return Number(value);
}

function toOptionalNumber(value: string | number | null): number | null {
  if (value == null || value === "") {
    return null;
  }

  return Number(value);
}

function getRelatedAsset(row: RealEstatePropertyRow): AssetRow {
  const asset = Array.isArray(row.asset) ? row.asset[0] : row.asset;

  if (!asset) {
    throw new Error(`Real estate property ${row.asset_id} is missing its asset record.`);
  }

  return asset;
}

async function mapCoverPhoto(
  storagePath: string | null,
  signedUrls?: Promise<Map<string, string>>
): Promise<RealEstateCoverPhoto | null> {
  if (!storagePath) {
    return null;
  }

  return {
    storagePath,
    signedUrl: (await (signedUrls ?? getSignedPropertyPhotoUrls([storagePath]))).get(storagePath) ?? null
  };
}

function mapPropertyFields(row: RealEstatePropertyRow, coverPhoto: RealEstateCoverPhoto | null): RealEstateAsset {
  const asset = getRelatedAsset(row);

  return {
    id: asset.id,
    name: asset.name,
    type: "real-estate",
    value: toNumber(asset.value),
    address: row.address,
    rentalStatus: row.rental_status,
    coverPhoto,
    latitude: toOptionalNumber(row.latitude),
    longitude: toOptionalNumber(row.longitude),
    mapZoom: row.map_zoom ?? 12,
    currentMarketValueSyncedAt: row.current_market_value_synced_at,
    county: row.county,
    purchasedAt: row.purchased_at,
    parcelNumber: row.parcel_number,
    purchasePrice: toNumber(row.purchase_price),
    cashInvested: toNumber(row.cash_invested),
    currentMarketValue: toNumber(row.current_market_value),
    remainingMortgageBalance: toNumber(row.remaining_mortgage_balance),
    monthlyRent: toNumber(row.monthly_rent),
    monthlyMortgage: toNumber(row.monthly_mortgage),
    buildingCost: toNumber(row.building_cost),
    landCost: toNumber(row.land_cost),
    totalDepreciation: toNumber(row.total_depreciation),
    rentMatchTolerance: toNumber(row.rent_match_tolerance)
  };
}

async function mapRealEstateProperty(row: RealEstatePropertyRow) {
  return mapPropertyFields(row, await mapCoverPhoto(row.cover_photo_storage_path));
}

async function mapPropertyWithScene(row: RealEstatePropertyRow, urls?: Promise<Map<string, string>>) {
  const storagePath = row.cover_photo_storage_path;
  const cover = mapCoverPhoto(storagePath, urls);
  const [coverPhoto, scene] = await Promise.all([
    cover,
    getPortfolioScene({
      coverPhoto: storagePath ? { storagePath, signedUrl: null } : null,
      latitude: toOptionalNumber(row.latitude),
      longitude: toOptionalNumber(row.longitude)
    }, cover.then(photo => photo?.signedUrl ?? null))
  ]);
  return { ...mapPropertyFields(row, coverPhoto), scene };
}

function mapBankConnection(row: BankConnectionPublicRow): RealEstateBankConnection {
  return {
    id: row.id,
    assetId: row.asset_id,
    provider: row.provider,
    providerItemId: row.provider_item_id,
    accountId: row.account_id,
    accountName: row.account_name,
    accountType: row.account_type,
    accountSubtype: row.account_subtype,
    institutionName: row.institution_name,
    institutionId: row.institution_id,
    lastFour: row.last_four,
    status: row.status,
    connectedAt: row.connected_at,
    lastSyncedAt: row.last_synced_at,
    rawTransactionsSyncedStartDate: row.raw_transactions_synced_start_date,
    rawTransactionsSyncedEndDate: row.raw_transactions_synced_end_date
  };
}

function mapSnapshot(row: RealEstateMetricSnapshotRow): RealEstateMetricSnapshot {
  return {
    id: row.id,
    assetId: row.asset_id,
    metricType: row.metric_type,
    value: toNumber(row.value),
    recordedAt: row.recorded_at,
    source: row.source,
    note: row.note
  };
}

function mapPropertyTransaction(
  row: RealEstatePropertyTransactionRow
): RealEstatePropertyTransaction {
  return {
    id: row.id,
    assetId: row.asset_id,
    rawBankTransactionId: row.raw_bank_transaction_id,
    bankConnectionId: row.bank_connection_id,
    provider: row.provider,
    providerTransactionId: row.provider_transaction_id,
    accountId: row.account_id,
    accountName: row.account_name,
    postedAt: row.posted_at,
    description: row.description,
    originalDescription: row.original_description,
    memo: row.memo,
    amount: toNumber(row.amount),
    direction: row.direction,
    classification: row.classification,
    category: row.category,
    rentPeriodMonth: row.rent_period_month,
    note: normalizeTransactionNote(row.note)
  };
}

function mapTransactionRule(row: RealEstateTransactionRuleRow): RealEstateTransactionRule {
  return {
    id: row.id,
    assignedAssetId: row.asset_id,
    name: row.name,
    containsText: row.contains_text,
    targetAmount: toNumber(row.target_amount),
    setTransactionName: row.set_transaction_name,
    category: row.category,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapMonthlyReview(row: RealEstateMonthlyReviewRow): RealEstateMonthlyReview {
  return {
    id: row.id,
    assetId: row.asset_id,
    reviewMonth: row.review_month,
    closedAt: row.closed_at,
    note: row.note
  };
}

function sortPropertiesByName<T extends Pick<RealEstateAsset, "id" | "name">>(
  properties: T[]
): T[] {
  return [...properties].sort(
    (left, right) =>
      left.name.localeCompare(right.name, undefined, {
        numeric: true,
        sensitivity: "base"
      }) || left.id.localeCompare(right.id)
  );
}

const getPropertyRows = cache(async (assetId?: string) => {
  const supabase = createServerSupabaseClient();

  const query = supabase
    .from("real_estate_properties")
    .select(
      `
      asset_id,
      address,
      rental_status,
      cover_photo_storage_path,
      latitude,
      longitude,
      map_zoom,
      current_market_value_synced_at,
      county,
      purchased_at,
      parcel_number,
      purchase_price,
      cash_invested,
      current_market_value,
      remaining_mortgage_balance,
      monthly_rent,
      monthly_mortgage,
      building_cost,
      land_cost,
      total_depreciation,
      rent_match_tolerance,
      asset:assets!inner (
        id,
        name,
        type,
        value
      )
    `
    )
    .order("created_at", { ascending: true });

  const { data, error } = await (assetId ? query.eq("asset_id", assetId) : query);
  if (error) {
    throw new Error(`Failed to load real estate assets: ${error.message}`);
  }

  return (data ?? []) as RealEstatePropertyRow[];
});

// The parent join limits a portfolio-wide read to the same properties as getPropertyRows.
type PropertyScope = string[] | "portfolio";
function portfolioJoin(scope: PropertyScope) {
  return scope === "portfolio" ? ",assets!inner(real_estate_properties!inner())" : "";
}

async function getBankConnectionRows(
  scope: PropertyScope
): Promise<BankConnectionPublicRow[]> {
  if (scope !== "portfolio" && scope.length === 0) {
    return [];
  }

  const supabase = createServerSupabaseClient();
  const query = supabase
    .from("real_estate_bank_connections")
    .select(`${BANK_CONNECTION_PUBLIC_COLUMNS}${portfolioJoin(scope)}`)
    .order("institution_name", { ascending: true })
    .order("account_name", { ascending: true });

  if (scope !== "portfolio") query.in("asset_id", scope);
  const { data, error } = await query.returns<BankConnectionPublicRow[]>();
  if (error) {
    throw new Error(`Failed to load bank connections: ${error.message}`);
  }

  return (data ?? []) as BankConnectionPublicRow[];
}

async function getSnapshotRows(assetId: string): Promise<RealEstateMetricSnapshotRow[]> {
  const supabase = createServerSupabaseClient();
  const query = supabase
    .from("real_estate_metric_snapshots")
    .select("id, asset_id, metric_type, value, recorded_at, source, note", { count: "exact" })
    .eq("asset_id", assetId)
    .or("metric_type.neq.current_market_value,source.neq.mock")
    .order("recorded_at", { ascending: true })
    .order("metric_type", { ascending: true })
    .order("id");
  const data = await readAllRows(query, "Failed to load property history");

  return (data ?? []) as RealEstateMetricSnapshotRow[];
}

async function getPropertyTransactionRows(
  scope: PropertyScope,
  { expenseMonth, reviewMonth, years }: { expenseMonth?: string; reviewMonth?: string; years?: string[] } = {}
): Promise<RealEstatePropertyTransactionRow[]> {
  if (scope !== "portfolio" && scope.length === 0) {
    return [];
  }

  const supabase = createServerSupabaseClient();
  const query = supabase
    .from("real_estate_property_transactions")
    .select(
      `
      id,
      asset_id,
      raw_bank_transaction_id,
      bank_connection_id,
      provider,
      provider_transaction_id,
      account_id,
      account_name,
      posted_at,
      description,
      original_description,
      memo,
      amount,
      direction,
      classification,
      category,
      rent_period_month,
      note
      ${portfolioJoin(scope)}
    `,
      { count: "exact" }
    )
    .order("posted_at", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id");
  if (scope !== "portfolio") query.in("asset_id", scope);
  if (expenseMonth) {
    const { startDate, endDate } = getMonthRange(expenseMonth);
    query.eq("classification", "expense").eq("direction", "debit")
      .gte("posted_at", startDate).lte("posted_at", endDate);
  }
  if (reviewMonth) {
    const { startDate, endDate } = getMonthRange(reviewMonth);
    const postedThisMonth = `posted_at.gte.${startDate},posted_at.lte.${endDate}`;
    query.or([
      `and(direction.eq.debit,${postedThisMonth})`,
      `and(direction.eq.credit,rent_period_month.is.null,${postedThisMonth})`,
      `and(direction.eq.credit,rent_period_month.eq.${startDate})`
    ].join(","));
  }
  if (years?.length) {
    query.or(years.flatMap(year => [
      `and(posted_at.gte.${year}-01-01,posted_at.lte.${year}-12-31)`,
      `and(rent_period_month.gte.${year}-01-01,rent_period_month.lte.${year}-12-01)`
    ]).join(","));
  }
  const data = await readAllRows(query.returns<RealEstatePropertyTransactionRow[]>(), "Failed to load property transactions");

  return (data ?? []) as RealEstatePropertyTransactionRow[];
}

async function getMonthlyReviewRows(
  scope: PropertyScope,
  reviewMonth?: string
): Promise<RealEstateMonthlyReviewRow[]> {
  if (scope !== "portfolio" && scope.length === 0) {
    return [];
  }

  const supabase = createServerSupabaseClient();
  const query = supabase
    .from("real_estate_monthly_reviews")
    .select(
      `
      id,
      asset_id,
      review_month,
      closed_at,
      note
      ${portfolioJoin(scope)}
    `,
      { count: "exact" }
    )
    .order("review_month", { ascending: false })
    .order("id");
  if (scope !== "portfolio") query.in("asset_id", scope);
  if (reviewMonth) query.eq("review_month", `${reviewMonth}-01`);
  const data = await readAllRows(query.returns<RealEstateMonthlyReviewRow[]>(), "Failed to load monthly reviews");

  return (data ?? []) as RealEstateMonthlyReviewRow[];
}

async function getTransactionRuleRows(): Promise<RealEstateTransactionRuleRow[]> {
  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase
    .from("real_estate_transaction_rules")
    .select(
      `
      id,
      asset_id,
      name,
      contains_text,
      target_amount,
      set_transaction_name,
      category,
      is_active,
      created_at,
      updated_at
    `
    )
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(`Failed to load transaction rules: ${error.message}`);
  }

  return (data ?? []) as RealEstateTransactionRuleRow[];
}

export async function getPropertyOptions(): Promise<Array<Pick<RealEstateAsset, "id" | "name" | "address">>> {
  if (isAssetBoardE2EFixtureMode()) {
    return getE2ERealEstateAssets().map(({ id, name, address }) => ({ id, name, address }));
  }
  const { data, error } = await createServerSupabaseClient()
    .from("real_estate_properties")
    .select("asset_id, address, asset:assets!inner(name)");
  if (error) throw new Error(`Failed to load property choices: ${error.message}`);
  return sortPropertiesByName((data ?? []).map(row => {
    const asset = Array.isArray(row.asset) ? row.asset[0] : row.asset;
    return { id: row.asset_id, address: row.address, name: asset.name };
  }));
}

export async function getRealEstateAssetsWithCoverPhoto(): Promise<RealEstateAssetDetail[]> {
  if (isAssetBoardE2EFixtureMode()) {
    return getE2ERealEstateAssetsWithCoverPhoto();
  }

  const rows = await getPropertyRows();
  const properties = sortPropertiesByName(
    await Promise.all(rows.map(mapRealEstateProperty))
  );
  const assetIds = properties.map((property) => property.id);
  const transactionRows = await getPropertyTransactionRows(assetIds);
  const [bankConnectionRows, monthlyReviewRows, transactions] = await Promise.all([
    getBankConnectionRows(assetIds),
    getMonthlyReviewRows(assetIds),
    Promise.resolve(transactionRows.map(mapPropertyTransaction))
  ]);
  const bankConnections = bankConnectionRows.map(mapBankConnection);
  const monthlyReviews = monthlyReviewRows.map(mapMonthlyReview);

  return properties.map((property) => ({
    ...property,
    snapshots: [],
    propertyTransactions: transactions.filter(
      (transaction) => transaction.assetId === property.id
    ),
    bankConnections: bankConnections.filter(
      (connection) => connection.assetId === property.id
    ),
    monthlyReviews: monthlyReviews.filter((review) => review.assetId === property.id)
  }));
}

export type PortfolioProperty = RealEstateAssetDetail & { scene: PortfolioScene | null };

async function getPortfolioTransactionDates() {
  const query = createServerSupabaseClient()
    .from("real_estate_property_transactions")
    .select(`posted_at, rent_period_month${portfolioJoin("portfolio")}`, { count: "exact" })
    .order("id")
    .returns<Pick<RealEstatePropertyTransactionRow, "posted_at" | "rent_period_month">[]>();
  return readAllRows(query, "Failed to load transaction years");
}

export async function getPortfolioProperties(
  page: "overview" | "portfolio" | "report",
  requestedYear?: string
) {
  const currentMonth = getCurrentMonth();
  const currentYear = currentMonth.slice(0, 4);
  const expenseMonth = page === "overview" ? currentMonth : undefined;
  if (isAssetBoardE2EFixtureMode()) {
    const fixtures = getE2ERealEstateAssetsWithCoverPhoto();
    const annualReportYears = getPortfolioAnnualReportYears(fixtures);
    const annualReportYear = getDefaultPortfolioAnnualReportYear(annualReportYears, requestedYear);
    const years = page === "portfolio" ? [annualReportYear, currentYear] : [annualReportYear];
    const properties = fixtures.map(property => ({
      ...property,
      propertyTransactions: expenseMonth
        ? getExpenseTransactionsForMonth(property.propertyTransactions, expenseMonth)
        : property.propertyTransactions.filter(transaction =>
          years.includes(transaction.postedAt.slice(0, 4)) ||
          years.includes(transaction.rentPeriodMonth?.slice(0, 4) ?? "")
        ),
      scene: getE2EPortfolioScene(property.id)
    }));
    return { properties, annualReportYear, annualReportYears };
  }

  const propertiesPromise = getPropertyRows().then(rows => {
    const urls = getSignedPropertyPhotoUrls(rows.flatMap(row => row.cover_photo_storage_path ?? []));
    return Promise.all(rows.map(row => mapPropertyWithScene(row, urls)));
  });
  const reviewsPromise = page === "overview" ? Promise.resolve([]) : getMonthlyReviewRows("portfolio");
  const annualYearsPromise = page === "overview"
    ? Promise.resolve([currentYear])
    : Promise.all([getPortfolioTransactionDates(), reviewsPromise]).then(([dates, reviews]) =>
      getPortfolioAnnualReportYears([{
        propertyTransactions: dates.map(row => ({ postedAt: row.posted_at, rentPeriodMonth: row.rent_period_month })),
        monthlyReviews: reviews.map(row => ({ reviewMonth: row.review_month }))
      }])
    );
  const annualYearPromise = annualYearsPromise.then(years => getDefaultPortfolioAnnualReportYear(years, requestedYear));
  const transactionsPromise = expenseMonth
    ? getPropertyTransactionRows("portfolio", { expenseMonth })
    : annualYearPromise.then(year => getPropertyTransactionRows("portfolio", {
      years: page === "portfolio" && year !== currentYear ? [year, currentYear] : [year]
    }));

  const [assets, transactionRows, reviewRows, connectionRows, annualReportYear, annualReportYears] = await Promise.all([
    propertiesPromise, transactionsPromise, reviewsPromise,
    page === "report" ? getBankConnectionRows("portfolio") : [],
    annualYearPromise, annualYearsPromise
  ]);
  const transactions = transactionRows.map(mapPropertyTransaction);
  const reviews = reviewRows.map(mapMonthlyReview);
  const connections = connectionRows.map(mapBankConnection);
  const properties: PortfolioProperty[] = sortPropertiesByName(assets).map(property => ({
    ...property,
    snapshots: [],
    propertyTransactions: transactions.filter(transaction => transaction.assetId === property.id),
    monthlyReviews: reviews.filter(review => review.assetId === property.id),
    bankConnections: connections.filter(connection => connection.assetId === property.id)
  }));
  return { properties, annualReportYear, annualReportYears };
}

export async function getPropertySettings(assetId: string) {
  if (isAssetBoardE2EFixtureMode()) return getE2ERealEstateAssetDetail(assetId);
  const [row] = await getPropertyRows(assetId);
  if (!row) return null;
  const [property, accounts] = await Promise.all([mapRealEstateProperty(row), getBankConnectionRows([assetId])]);
  return { ...property, bankConnections: accounts.map(mapBankConnection) };
}

type DetailSection = "performance" | "monthly-review" | "financial-details";

async function loadPropertyDetail(assetId: string, section?: DetailSection, reviewMonth?: string) {
  const includeHistory = section === undefined || section === "performance";
  const includeReview = section !== "financial-details";
  if (isAssetBoardE2EFixtureMode()) {
    const property = getE2ERealEstateAssetDetail(assetId);
    if (!property) return null;
    return {
      ...property,
      snapshots: includeHistory ? property.snapshots : [],
      bankConnections: includeReview ? property.bankConnections : [],
      propertyTransactions: reviewMonth
        ? property.propertyTransactions.filter(transaction => getTransactionReviewMonth(transaction) === reviewMonth)
        : property.propertyTransactions,
      monthlyReviews: includeReview
        ? property.monthlyReviews?.filter(review => !reviewMonth || review.reviewMonth.slice(0, 7) === reviewMonth)
        : []
    };
  }

  // All queries are scoped to the requested property and can start together.
  const [property, snapshots, bankConnections, transactions, reviews] = await Promise.all([
    getPropertyRows(assetId).then(([row]) => row ? mapPropertyFields(row, null) : null),
    includeHistory ? getSnapshotRows(assetId) : [],
    includeReview ? getBankConnectionRows([assetId]) : [],
    getPropertyTransactionRows([assetId], { reviewMonth }),
    includeReview ? getMonthlyReviewRows([assetId], reviewMonth) : []
  ]);
  if (!property) return null;

  return {
    ...property,
    snapshots: snapshots.map(mapSnapshot),
    bankConnections: bankConnections.map(mapBankConnection),
    propertyTransactions: transactions.map(mapPropertyTransaction),
    monthlyReviews: reviews.map(mapMonthlyReview)
  };
}

export async function getPropertyName(assetId: string): Promise<string | null> {
  if (isAssetBoardE2EFixtureMode()) {
    return getE2ERealEstateAssetDetail(assetId)?.name ?? null;
  }

  const [row] = await getPropertyRows(assetId);
  return row ? getRelatedAsset(row).name : null;
}

export async function getPropertyDisplay(assetId: string) {
  if (isAssetBoardE2EFixtureMode()) {
    const property = getE2ERealEstateAssetDetail(assetId);
    return property ? { property, scene: getE2EPortfolioScene(property.id) } : null;
  }

  const [row] = await getPropertyRows(assetId);
  if (!row) return null;
  const { scene, ...property } = await mapPropertyWithScene(row);
  return { property, scene };
}

export function getPropertyPageData(assetId: string, section: DetailSection, reviewMonth?: string) {
  return loadPropertyDetail(assetId, section, section === "monthly-review" ? reviewMonth ?? getCurrentMonth() : undefined);
}

export function getRealEstateAssetDetail(assetId: string, month?: string): Promise<RealEstateAssetDetail | null> {
  return loadPropertyDetail(assetId, month ? "monthly-review" : undefined, month?.slice(0, 7));
}

export async function getRealEstateTransactionRules(): Promise<
  RealEstateTransactionRule[]
> {
  if (isAssetBoardE2EFixtureMode()) {
    return getE2ERealEstateTransactionRules();
  }

  const rows = await getTransactionRuleRows();

  return rows.map(mapTransactionRule);
}

export async function getActiveRealEstateTransactionRules(): Promise<
  RealEstateTransactionRule[]
> {
  const rules = await getRealEstateTransactionRules();

  return rules.filter((rule) => rule.isActive);
}
