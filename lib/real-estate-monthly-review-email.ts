import type { MonthlyReviewAssessment } from "@/lib/real-estate-monthly-review";
import { sendReportEmail, type ReportEmailContent, type ReportEmailSendResult } from "@/lib/report-email";
export interface MonthlyReviewEmailPropertySummary {
  assetId: string;
  blockers: string[];
  error: string | null;
  expenseStatus: "ready" | "needs_review";
  expenseTransactionsNeedingReview: number;
  propertyName: string;
  reviewUrl: string;
  recordedExpenseCount: number;
  recordedExpenses: number;
  rentCollected: number;
  rentVariance: MonthlyReviewAssessment["rentVariance"];
  rentCreditsNeedingReview: number;
  rentStatus: "ready" | "needs_review";
  status: string;
  targetRent: number;
}

export interface MonthlyReviewEmailSummary {
  dryRun: boolean;
  properties: MonthlyReviewEmailPropertySummary[];
  requiresReview: boolean;
  reviewMonth: string;
}

export type MonthlyReviewEmailRenderResult = ReportEmailContent;
export type MonthlyReviewEmailSendResult = ReportEmailSendResult;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getStatusLabel(status: string): string {
  if (status === "closed") {
    return "Closed";
  }

  if (status === "would_close") {
    return "Would close";
  }

  if (status === "error") {
    return "Needs review";
  }

  return "Needs review";
}

function getStatusColor(status: string): { background: string; color: string } {
  if (status === "closed" || status === "would_close") {
    return {
      background: "#dcfce7",
      color: "#166534"
    };
  }

  return {
    background: "#fee2e2",
    color: "#991b1b"
  };
}

const currencyFormatter = new Intl.NumberFormat("en-US", {
  currency: "USD",
  maximumFractionDigits: 0,
  style: "currency"
});

function formatCurrency(value: number): string {
  return currencyFormatter.format(value);
}

interface PropertyDetailLine {
  isWarning: boolean;
  label: string;
  value: string;
}

function shouldHighlightRent(property: MonthlyReviewEmailPropertySummary): boolean {
  return (
    (property.status === "blocked" || property.status === "error") &&
    (property.rentCollected <= 0 || property.rentStatus === "needs_review")
  );
}

function getPropertyDetails(
  property: MonthlyReviewEmailPropertySummary
): PropertyDetailLine[] {
  return [
    {
      isWarning: Boolean(property.rentVariance) || shouldHighlightRent(property),
      label: "Rent received",
      value: `${formatCurrency(property.rentCollected)} / ${formatCurrency(
        property.targetRent
      )}`
    },
    ...(property.rentVariance ? [{ isWarning: true, label: "Rent variance", value: property.rentVariance.message }] : []),
    {
      isWarning: false,
      label: "Recorded expenses",
      value: formatCurrency(property.recordedExpenses)
    },
    {
      isWarning: false,
      label: "Expense transactions",
      value: String(property.recordedExpenseCount)
    },
    {
      isWarning: property.rentCreditsNeedingReview > 0,
      label: "Rent credits needing review",
      value: String(property.rentCreditsNeedingReview)
    },
    {
      isWarning: property.expenseTransactionsNeedingReview > 0,
      label: "Expense transactions needing review",
      value: String(property.expenseTransactionsNeedingReview)
    }
  ];
}

export function getMonthlyReviewEmailSubject(
  summary: Pick<MonthlyReviewEmailSummary, "requiresReview" | "reviewMonth">
): string {
  return summary.requiresReview
    ? `Monthly Review Needs Review: ${summary.reviewMonth}`
    : `Monthly Review Closed: ${summary.reviewMonth}`;
}

export function renderMonthlyReviewEmail(
  summary: MonthlyReviewEmailSummary
): MonthlyReviewEmailRenderResult {
  const subject = getMonthlyReviewEmailSubject(summary);
  const intro = summary.requiresReview
    ? "Review the flagged items for the properties below."
    : "Monthly review completed successfully.";
  const escapedMonth = escapeHtml(summary.reviewMonth);
  const rows = summary.properties
    .map((property) => {
      const statusColor = getStatusColor(property.status);
      const blockers = property.blockers.length
        ? `<ul style="margin:8px 0 0 18px;padding:0;color:#991b1b;">${property.blockers
            .map((blocker) => `<li>${escapeHtml(blocker)}</li>`)
            .join("")}</ul>`
        : '<p style="margin:8px 0 0;color:#166534;">No blockers.</p>';
      const details = getPropertyDetails(property)
        .map((detail) => {
          const style = detail.isWarning
            ? "color:#991b1b;font-weight:700;"
            : "color:#374151;";

          return `<li style="${style}">${escapeHtml(detail.label)}: ${escapeHtml(
            detail.value
          )}</li>`;
        })
        .join("");

      return `
        <tr>
          <td style="padding:16px;border-top:1px solid #e5e7eb;vertical-align:top;">
            <p style="margin:0 0 6px;font-weight:700;color:#111827;">${escapeHtml(
              property.propertyName
            )}</p>
            <span style="display:inline-block;border-radius:6px;background:${statusColor.background};color:${statusColor.color};padding:3px 8px;font-size:12px;font-weight:700;">
              ${escapeHtml(getStatusLabel(property.status))}
            </span>
            ${blockers}
          </td>
          <td style="padding:16px;border-top:1px solid #e5e7eb;vertical-align:top;color:#374151;">
            <ul style="margin:0 0 12px 18px;padding:0;">${details}</ul>
            <a href="${escapeHtml(
              property.reviewUrl
            )}" style="color:#2563eb;font-weight:700;text-decoration:none;">Open monthly review</a>
          </td>
        </tr>
      `;
    })
    .join("");
  const html = `
    <!doctype html>
    <html>
      <body style="margin:0;background:#f9fafb;font-family:Arial,Helvetica,sans-serif;color:#111827;">
        <div style="max-width:760px;margin:0 auto;padding:28px 16px;">
          <div style="background:#ffffff;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">
            <div style="padding:20px 24px;border-bottom:1px solid #e5e7eb;">
              <p style="margin:0 0 6px;color:#6b7280;font-size:13px;font-weight:700;text-transform:uppercase;">AssetBoard monthly review</p>
              <h1 style="margin:0;font-size:22px;line-height:1.25;color:#111827;">${escapedMonth}</h1>
              <p style="margin:10px 0 0;color:#4b5563;">${escapeHtml(intro)}</p>
            </div>
            <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;">
              <tbody>${rows}</tbody>
            </table>
          </div>
        </div>
      </body>
    </html>
  `;
  const textLines = [
    subject,
    "",
    intro,
    "",
    ...summary.properties.flatMap((property) => [
      `${property.propertyName}: ${getStatusLabel(property.status)}`,
      ...(property.blockers.length
        ? property.blockers.map((blocker) => `- ${blocker}`)
        : ["- No blockers"]),
      ...getPropertyDetails(property).map(
        (detail) => `- ${detail.label}: ${detail.value}`
      ),
      `- Review: ${property.reviewUrl}`,
      ""
    ])
  ];

  return {
    html,
    subject,
    text: textLines.join("\n").trim()
  };
}

export async function sendMonthlyReviewEmail({
  env = process.env,
  fetchImpl = fetch,
  summary
}: {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  summary: MonthlyReviewEmailSummary;
}): Promise<MonthlyReviewEmailSendResult> {
  return sendReportEmail({
    rendered: renderMonthlyReviewEmail(summary),
    dryRun: summary.dryRun,
    env,
    fetchImpl,
    fallbackError: "Could not send monthly review email."
  });
}
