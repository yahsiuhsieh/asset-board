import { TransactionRulesPage } from "@/components/real-estate/TransactionRulesPage";
import {
  getPropertyOptions,
  getRealEstateTransactionRules
} from "@/lib/real-estate";

export const metadata = { title: "Transaction rules" };

export const dynamic = "force-dynamic";

export default async function RealEstateRulesPage() {
  const [properties, rules] = await Promise.all([
    getPropertyOptions(),
    getRealEstateTransactionRules()
  ]);

  return <TransactionRulesPage properties={properties.map(({ id, name }) => ({ id, name }))} rules={rules} />;
}
