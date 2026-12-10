import type { PortfolioProperty } from "@/lib/real-estate";
import { PortfolioWorkspace } from "./PortfolioWorkspace";
import {
  calculateAnnualNOI,
  calculateCapRate,
  calculateMonthlyNetCashFlow,
  calculateMonthlyNOI,
  calculatePropertyEquity
} from "@/lib/calculations";
import { getPortfolioAnnualStatement } from "@/lib/real-estate-annual-statement";
import { getRentalIncomeForMonth } from "@/lib/real-estate-monthly-review";

interface RealEstateListPageProps {
  properties: PortfolioProperty[];
  annualReportYear: string;
  annualReportYears: string[];
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function getCurrentMonthRentCollected(property: PortfolioProperty): number {
  return getRentalIncomeForMonth(property.propertyTransactions);
}

export function RealEstateListPage({
  annualReportYear,
  annualReportYears,
  properties
}: RealEstateListPageProps) {
  const portfolioValue = sum(properties.map((property) => property.value));
  const equity = sum(properties.map(calculatePropertyEquity));
  const mortgageBalance = sum(
    properties.map((property) => property.remainingMortgageBalance)
  );
  const cashFlow = sum(properties.map(calculateMonthlyNetCashFlow));
  const monthlyRent = sum(properties.map((property) => property.monthlyRent));
  const monthlyNOI = sum(properties.map(calculateMonthlyNOI));
  const annualNOI = sum(properties.map(calculateAnnualNOI));
  const hasValuations = properties.every(property => property.currentMarketValue > 0 && property.value > 0);
  const portfolioCapRate = portfolioValue > 0 && hasValuations
    ? annualNOI / portfolioValue
    : null;
  const rentCollected = sum(properties.map(getCurrentMonthRentCollected));
  const collectionRate = monthlyRent > 0 ? rentCollected / monthlyRent : null;
  const pendingRentCount = properties.filter(
    (property) =>
      property.monthlyRent > 0 && getCurrentMonthRentCollected(property) < property.monthlyRent
  ).length;
  const annualStatement = getPortfolioAnnualStatement(properties, annualReportYear);
  const annualRowsByPropertyId = new Map(
    annualStatement.propertyRows.map((row) => [row.propertyId, row])
  );

  const rows = properties.map(property => {
    const row = annualRowsByPropertyId.get(property.id);
    return {
      id: property.id, name: property.name, address: property.address,
      rentalStatus: property.rentalStatus,
      scene: property.scene, cover: property.coverPhoto?.signedUrl ?? null,
      value: property.currentMarketValue, capRate: calculateCapRate(property),
      flow: row?.cashFlowAfterDebtService ?? 0, expenseRatio: row?.expenseRatio ?? null
    };
  });

  return (
    <PortfolioWorkspace
      properties={rows} year={annualReportYear} years={annualReportYears}
      totals={{ portfolioValue, equity, mortgageBalance, cashFlow, monthlyRent, monthlyNOI,
        portfolioCapRate, rentCollected, collectionRate, pendingRentCount }}
    />
  );
}
