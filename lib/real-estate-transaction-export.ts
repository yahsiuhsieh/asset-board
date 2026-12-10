import { getTransactionNoteCsvValue } from "@/lib/real-estate-transaction-notes";
import { getPeriodTransactions } from "@/lib/real-estate-annual-period";
import type {
  RealEstateAssetDetail,
  RealEstatePropertyTransaction
} from "@/types/wealth";

export interface PortfolioAnnualTransactionExportRow {
  date: string;
  type: "rental_income" | "expense";
  category: string;
  description: string;
  note: string;
  account: string;
  amount: number;
  propertyId: string;
  propertyName: string;
  propertyAddress: string;
}

function isExportableTransaction(
  transaction: RealEstatePropertyTransaction
): boolean {
  return (
    transaction.classification === "rental_income" ||
    transaction.classification === "expense"
  );
}

export function getPortfolioAnnualExportRows(
  properties: RealEstateAssetDetail[],
  year: string,
  throughMonth?: string | null
): PortfolioAnnualTransactionExportRow[] {
  return properties
    .flatMap((property) =>
      getPeriodTransactions(property.propertyTransactions, year, throughMonth)
        .filter(isExportableTransaction)
        .map((transaction) => ({
          date: transaction.postedAt,
          type: transaction.classification as "rental_income" | "expense",
          category: transaction.category ?? "",
          description: transaction.description,
          note: getTransactionNoteCsvValue(transaction.note),
          account: transaction.accountName,
          amount: Math.abs(transaction.amount),
          propertyId: property.id,
          propertyName: property.name,
          propertyAddress: property.address
        }))
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.propertyName.localeCompare(b.propertyName) ||
        a.description.localeCompare(b.description)
    );
}
