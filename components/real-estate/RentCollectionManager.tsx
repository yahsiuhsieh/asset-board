import { DollarSign, Search } from "lucide-react";
import type { RealEstateAssetDetail } from "@/types/wealth";
import type { MonthlyReviewAssessment } from "@/lib/real-estate-monthly-review";
import { RentTransactionMatchPreview } from "./RentTransactionMatchPreview";
import { ReviewTaskDialog } from "./ReviewTaskDialog";
import s from "./detail.module.css";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function RentCollectionManager({ property, assessment, monthName }: {
  property: RealEstateAssetDetail;
  assessment: MonthlyReviewAssessment;
  monthName: string;
}) {
  const { rentCollected, targetRent, reviewMonth, rentVariance, unclassifiedRentCreditCount } = assessment;
  const status = targetRent <= 0 ? "No rent target" : rentCollected >= targetRent ? "Collected" : rentCollected > 0 ? "Partial" : "Pending";
  const summary = unclassifiedRentCreditCount ? unclassifiedRentCreditCount + " rent credits to review"
    : rentVariance && rentCollected > 0 ? rentVariance.message
    : rentCollected ? "Rent recorded for " + monthName : "No rent recorded for " + monthName;
  return <section className={s.taskCard}>
    <div className={s.taskHeading}><span className={s.taskIcon}><DollarSign size={17}/></span><h3>Rent collection</h3>
      <small data-tone={status === "Pending" || status === "Partial" ? "warning" : status === "Collected" ? "ready" : undefined}>{status}</small></div>
    <div className={s.taskValue}><b className={rentCollected > 0 ? s.gain : undefined}>{rentCollected > 0 && "+"}{money.format(rentCollected)}</b>
      <span>of {money.format(targetRent)} target</span></div>
    <div className={s.taskActions}><p><strong>{summary}</strong>Match bank credits to the correct rent month.</p>
      <ReviewTaskDialog label="Find rent income" icon={<Search size={16}/>} variant="primary">
        <RentTransactionMatchPreview property={property} reviewMonth={reviewMonth} isReviewClosed={false}/>
      </ReviewTaskDialog>
    </div>
  </section>;
}
