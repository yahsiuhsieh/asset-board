export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const currencyFormatter = new Intl.NumberFormat("en-US", {
  currency: "USD",
  maximumFractionDigits: 0,
  style: "currency"
});

export function formatEmailCurrency(value: number): string {
  return currencyFormatter.format(value);
}

export interface ReportEmailContent {
  html: string;
  subject: string;
  text: string;
}

export type ReportEmailSendResult =
  | {
      html: string;
      status: "dry_run" | "skipped";
      subject: string;
      text: string;
      warning: string;
    }
  | {
      id: string | null;
      status: "sent";
      subject: string;
    }
  | {
      error: string;
      html: string;
      status: "failed";
      subject: string;
      text: string;
    };

function getMissingEmailEnv(env: NodeJS.ProcessEnv): string[] {
  return [
    "RESEND_API_KEY",
    "MONTHLY_REVIEW_NOTIFY_EMAIL_TO",
    "MONTHLY_REVIEW_NOTIFY_EMAIL_FROM",
    "ASSETBOARD_APP_URL"
  ].filter((name) => !env[name]?.trim());
}

export async function sendReportEmail({
  rendered, dryRun, env = process.env, fetchImpl = fetch, fallbackError
}: {
  rendered: ReportEmailContent;
  dryRun: boolean;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  fallbackError: string;
}): Promise<ReportEmailSendResult> {
  if (dryRun) {
    return {
      ...rendered,
      status: "dry_run",
      warning: "Dry run: email was not sent."
    };
  }

  const missingEnv = getMissingEmailEnv(env);

  if (missingEnv.length > 0) {
    return {
      ...rendered,
      status: "skipped",
      warning: `Email was not sent because env vars are missing: ${missingEnv.join(", ")}.`
    };
  }

  try {
    const response = await fetchImpl("https://api.resend.com/emails", {
      body: JSON.stringify({
        from: env.MONTHLY_REVIEW_NOTIFY_EMAIL_FROM,
        html: rendered.html,
        subject: rendered.subject,
        text: rendered.text,
        to: env.MONTHLY_REVIEW_NOTIFY_EMAIL_TO
      }),
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json"
      },
      method: "POST"
    });
    const responseBody = (await response.json().catch(() => null)) as {
      error?: { message?: string };
      id?: string;
      message?: string;
    } | null;

    if (!response.ok) {
      return {
        ...rendered,
        error:
          responseBody?.error?.message ??
          responseBody?.message ??
          `Resend request failed with status ${response.status}.`,
        status: "failed"
      };
    }

    return {
      id: responseBody?.id ?? null,
      status: "sent",
      subject: rendered.subject
    };
  } catch (error) {
    return {
      ...rendered,
      error: error instanceof Error ? error.message : fallbackError,
      status: "failed"
    };
  }
}
