import type { PortfolioScene } from "@/lib/portfolio-scenes";
import type {
  Asset,
  RealEstateAsset,
  RealEstateAssetDetail,
  RealEstateExpenseCategory,
  RealEstateMetricType,
  RealEstatePropertyTransaction,
  RealEstateTransactionRule
} from "@/types/wealth";

const fixtureYear = "2026";
const fixtureMonths = Array.from({ length: 12 }, (_, index) =>
  String(index + 1).padStart(2, "0")
);

export function isAssetBoardE2EFixtureMode(): boolean {
  const isEnabled = process.env.ASSETBOARD_E2E_FIXTURES === "1";

  if (isEnabled && process.env.NODE_ENV === "production") {
    throw new Error("ASSETBOARD_E2E_FIXTURES cannot be enabled in production.");
  }

  return isEnabled;
}

export function getE2EPortfolioScene(assetId: string): PortfolioScene | null {
  if (assetId !== "e2e-cedar-park-duplex") return null;
  // A synthetic parcel image keeps browser checks independent of map services.
  const image = '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="200"><rect width="640" height="200" fill="#adc1a9"/><path d="M0 160L640 80" stroke="#ddd8ce" stroke-width="22"/><rect x="375" y="63" width="56" height="34" fill="#776e65"/></svg>';
  return { src: "data:image/svg+xml," + encodeURIComponent(image), aspect: 3.2, x: 0.63, y: 0.4, credit: "Fixture imagery" };
}

function makeMonthlyReviews(assetId: string, startMonth = 1) {
  return fixtureMonths.slice(startMonth - 1).map((month) => ({
    id: `${assetId}-review-${month}`,
    assetId,
    reviewMonth: `${fixtureYear}-${month}-01`,
    closedAt: `${fixtureYear}-${month}-27T16:00:00.000Z`,
    note: "E2E fixture monthly review."
  }));
}

function makeRentTransactions({
  accountName,
  assetId,
  monthlyRent,
  periods
}: {
  accountName: string;
  assetId: string;
  monthlyRent: number;
  periods: string[];
}): RealEstatePropertyTransaction[] {
  return periods.map((period) => ({
    id: `${assetId}-rent-${period}`,
    assetId,
    rawBankTransactionId: `${assetId}-raw-rent-${period}`,
    bankConnectionId: `${assetId}-bank`,
    provider: "plaid",
    providerTransactionId: `${assetId}-provider-rent-${period}`,
    accountId: `${assetId}-operating`,
    accountName,
    postedAt: `${period}-05`,
    description: "Tenant Rent Payment",
    originalDescription: "ACH CREDIT TENANT RENT",
    memo: null,
    amount: monthlyRent,
    direction: "credit",
    classification: "rental_income",
    category: null,
    rentPeriodMonth: `${period}-01`,
    note: null
  }));
}

function makeExpenseTransactions({
  accountName,
  assetId,
  periods
}: {
  accountName: string;
  assetId: string;
  periods: string[];
}): RealEstatePropertyTransaction[] {
  const expensePattern: Array<{
    amount: number;
    category: RealEstateExpenseCategory;
    day: number;
    description: string;
  }> = [
    {
      amount: 285.42,
      category: "maintenance",
      day: 12,
      description: "Austin Property Repairs"
    },
    {
      amount: 142.18,
      category: "utilities",
      day: 16,
      description: "City Utilities"
    },
    {
      amount: 410,
      category: "insurance",
      day: 18,
      description: "Landlord Insurance"
    },
    {
      amount: 960,
      category: "taxes",
      day: 20,
      description: "County Property Tax Escrow"
    }
  ];

  return periods.map((period, index) => {
    const expense = expensePattern[index % expensePattern.length];

    return {
      id: `${assetId}-expense-${period}`,
      assetId,
      rawBankTransactionId: `${assetId}-raw-expense-${period}`,
      bankConnectionId: `${assetId}-bank`,
      provider: "plaid",
      providerTransactionId: `${assetId}-provider-expense-${period}`,
      accountId: `${assetId}-operating`,
      accountName,
      postedAt: `${period}-${expense.day}`,
      description: expense.description,
      originalDescription: expense.description.toUpperCase(),
      memo: null,
      amount: expense.amount,
      direction: "debit",
      classification: "expense",
      category: expense.category,
      rentPeriodMonth: null,
      note: null
    };
  });
}

function makeSnapshots({
  assetId,
  currentMarketValue,
  monthlyMortgage,
  monthlyRent,
  remainingMortgageBalance
}: {
  assetId: string;
  currentMarketValue: number;
  monthlyMortgage: number;
  monthlyRent: number;
  remainingMortgageBalance: number;
}) {
  const snapshotValues: Array<{
    metricType: RealEstateMetricType;
    value: number;
  }> = [
    {
      metricType: "current_market_value",
      value: currentMarketValue - 12000
    },
    {
      metricType: "current_market_value",
      value: currentMarketValue
    },
    {
      metricType: "remaining_mortgage_balance",
      value: remainingMortgageBalance + 6000
    },
    {
      metricType: "remaining_mortgage_balance",
      value: remainingMortgageBalance
    },
    {
      metricType: "monthly_rent",
      value: monthlyRent
    },
    {
      metricType: "monthly_mortgage",
      value: monthlyMortgage
    }
  ];

  return snapshotValues.map((snapshot, index) => ({
    id: `${assetId}-snapshot-${index + 1}`,
    assetId,
    metricType: snapshot.metricType,
    value: snapshot.value,
    recordedAt: index % 2 === 0 ? "2026-01-01" : "2026-04-01",
    source: "provider" as const,
    note: "E2E fixture snapshot."
  }));
}

function makeProperty({
  address,
  buildingCost,
  cashInvested,
  county,
  currentMarketValue,
  landCost,
  monthlyMortgage,
  monthlyRent,
  name,
  parcelNumber,
  propertyId,
  purchasedAt,
  purchasePrice,
  remainingMortgageBalance,
  startMonth = 1
}: {
  address: string;
  buildingCost: number;
  cashInvested: number;
  county: string;
  currentMarketValue: number;
  landCost: number;
  monthlyMortgage: number;
  monthlyRent: number;
  name: string;
  parcelNumber: string;
  propertyId: string;
  purchasedAt: string;
  purchasePrice: number;
  remainingMortgageBalance: number;
  startMonth?: number;
}): RealEstateAssetDetail {
  const accountName = `${name} Operating Checking`;
  const periods = fixtureMonths.slice(startMonth - 1).map(month => `${fixtureYear}-${month}`);
  if (purchasedAt < `${fixtureYear}-01-01`) {
    periods.push("2025-12");
  }

  return {
    id: propertyId,
    name,
    type: "real-estate",
    value: currentMarketValue,
    address,
    rentalStatus: "rented",
    latitude: null,
    longitude: null,
    mapZoom: 12,
    currentMarketValueSyncedAt: "2026-04-15T12:00:00.000Z",
    county,
    purchasedAt,
    parcelNumber,
    purchasePrice,
    cashInvested,
    currentMarketValue,
    remainingMortgageBalance,
    monthlyRent,
    monthlyMortgage,
    buildingCost,
    landCost,
    totalDepreciation: Math.round(buildingCost * 0.03),
    rentMatchTolerance: 75,
    coverPhoto: {
      storagePath: `${propertyId}/cover.jpg`,
      signedUrl: null
    },
    snapshots: makeSnapshots({
      assetId: propertyId,
      currentMarketValue,
      monthlyMortgage,
      monthlyRent,
      remainingMortgageBalance
    }),
    propertyTransactions: [
      ...makeRentTransactions({
        accountName,
        assetId: propertyId,
        monthlyRent,
        periods
      }),
      ...makeExpenseTransactions({
        accountName,
        assetId: propertyId,
        periods
      })
    ].sort((left, right) => right.postedAt.localeCompare(left.postedAt)),
    bankConnections: [
      {
        id: `${propertyId}-bank`,
        assetId: propertyId,
        provider: "plaid",
        providerItemId: `${propertyId}-item`,
        accountId: `${propertyId}-operating`,
        accountName,
        accountType: "depository",
        accountSubtype: "checking",
        institutionName: "Fixture Bank",
        institutionId: "fixture-bank",
        lastFour: propertyId === "e2e-cedar-park-duplex" ? "1100" : "2201",
        status: "active",
        connectedAt: "2026-01-01T12:00:00.000Z",
        lastSyncedAt: "2026-12-31T18:00:00.000Z",
        rawTransactionsSyncedStartDate: `${fixtureYear}-${String(startMonth).padStart(2, "0")}-01`,
        rawTransactionsSyncedEndDate: "2026-12-31"
      }
    ],
    monthlyReviews: makeMonthlyReviews(propertyId, startMonth)
  };
}

const fixtureProperties: RealEstateAssetDetail[] = [
  makeProperty({
    propertyId: "e2e-cedar-park-duplex",
    name: "Cedar Park Duplex",
    address: "1100 Cypress Creek Rd, Cedar Park, TX 78613",
    county: "Williamson",
    parcelNumber: "CP-1100",
    purchasedAt: "2025-08-15",
    purchasePrice: 520000,
    cashInvested: 130000,
    currentMarketValue: 565000,
    remainingMortgageBalance: 360000,
    monthlyRent: 3200,
    monthlyMortgage: 2050,
    buildingCost: 390000,
    landCost: 130000
  }),
  makeProperty({
    propertyId: "e2e-round-rock-townhome",
    name: "Round Rock Townhome",
    address: "2201 Sunrise Rd, Round Rock, TX 78664",
    county: "Williamson",
    parcelNumber: "RR-2201",
    purchasedAt: "2026-02-10",
    purchasePrice: 390000,
    cashInvested: 105000,
    currentMarketValue: 415000,
    remainingMortgageBalance: 255000,
    monthlyRent: 2400,
    monthlyMortgage: 1500,
    buildingCost: 292500,
    landCost: 97500,
    startMonth: 2
  })
];

const fixtureRules: RealEstateTransactionRule[] = [
  {
    id: "e2e-rule-utilities",
    assignedAssetId: "e2e-cedar-park-duplex",
    name: "City utilities",
    containsText: "CITY UTILITIES",
    targetAmount: 142.18,
    setTransactionName: "City Utilities",
    category: "utilities",
    isActive: true,
    createdAt: "2026-01-01T12:00:00.000Z",
    updatedAt: "2026-01-01T12:00:00.000Z"
  },
  {
    id: "e2e-rule-repairs",
    assignedAssetId: "e2e-round-rock-townhome",
    name: "Property repairs",
    containsText: "PROPERTY REPAIRS",
    targetAmount: 285.42,
    setTransactionName: "Property Repairs",
    category: "maintenance",
    isActive: false,
    createdAt: "2026-02-01T12:00:00.000Z",
    updatedAt: "2026-02-01T12:00:00.000Z"
  }
];

function cloneProperty(property: RealEstateAssetDetail): RealEstateAssetDetail {
  return {
    ...property,
    coverPhoto: property.coverPhoto ? { ...property.coverPhoto } : null,
    snapshots: property.snapshots.map((snapshot) => ({ ...snapshot })),
    propertyTransactions: property.propertyTransactions.map((transaction) => ({
      ...transaction
    })),
    bankConnections: property.bankConnections.map((connection) => ({
      ...connection
    })),
    monthlyReviews: property.monthlyReviews.map((review) => ({ ...review }))
  };
}

export function getE2ERealEstateAssetsWithCoverPhoto(): RealEstateAssetDetail[] {
  return fixtureProperties.map(cloneProperty);
}

export function getE2ERealEstateAssets(): RealEstateAsset[] {
  return getE2ERealEstateAssetsWithCoverPhoto().map((property) => ({
    id: property.id,
    name: property.name,
    type: property.type,
    value: property.value,
    address: property.address,
    rentalStatus: property.rentalStatus,
    coverPhoto: property.coverPhoto ? { ...property.coverPhoto } : null,
    latitude: property.latitude,
    longitude: property.longitude,
    mapZoom: property.mapZoom,
    currentMarketValueSyncedAt: property.currentMarketValueSyncedAt,
    county: property.county,
    purchasedAt: property.purchasedAt,
    parcelNumber: property.parcelNumber,
    purchasePrice: property.purchasePrice,
    cashInvested: property.cashInvested,
    currentMarketValue: property.currentMarketValue,
    remainingMortgageBalance: property.remainingMortgageBalance,
    monthlyRent: property.monthlyRent,
    monthlyMortgage: property.monthlyMortgage,
    buildingCost: property.buildingCost,
    landCost: property.landCost,
    totalDepreciation: property.totalDepreciation,
    rentMatchTolerance: property.rentMatchTolerance,
    propertyTransactions: property.propertyTransactions.map((transaction) => ({
      ...transaction
    }))
  }));
}

export function getE2ERealEstateAssetDetail(
  assetId: string
): RealEstateAssetDetail | null {
  return (
    getE2ERealEstateAssetsWithCoverPhoto().find((property) => property.id === assetId) ??
    null
  );
}

export function getE2ERealEstateTransactionRules(): RealEstateTransactionRule[] {
  return fixtureRules.map((rule) => ({ ...rule }));
}

export function getOverviewSampleAssets(): Exclude<Asset, RealEstateAsset>[] {
  if (!isAssetBoardE2EFixtureMode()) return [];
  return [
    { id: "e2e-vti", type: "stock", name: "Vanguard Total Stock Market ETF", ticker: "VTI", shares: 300, averageCost: 250, currentPrice: 280, value: 84000 },
    { id: "e2e-aapl", type: "stock", name: "Apple", ticker: "AAPL", shares: 200, averageCost: 220, currentPrice: 250, value: 50000 },
    { id: "e2e-msft", type: "stock", name: "Microsoft", ticker: "MSFT", shares: 50, averageCost: 350, currentPrice: 400, value: 20000 },
    { id: "e2e-btc", type: "crypto", name: "Bitcoin", symbol: "BTC", quantity: 0.3, averageCost: 80000, currentPrice: 90000, value: 27000 },
    { id: "e2e-eth", type: "crypto", name: "Ethereum", symbol: "ETH", quantity: 3, averageCost: 2500, currentPrice: 3000, value: 9000 },
    { id: "e2e-car", type: "car", name: "2022 Toyota RAV4", make: "Toyota", model: "RAV4", year: 2022, value: 32000, loanBalance: 12000 }
  ];
}
