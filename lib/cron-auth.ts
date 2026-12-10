import { createHash, timingSafeEqual } from "node:crypto";

export function isAuthorizedCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization");
  if (!secret || !header) return false;

  const supplied = createHash("sha256").update(header).digest();
  const expected = createHash("sha256").update(`Bearer ${secret}`).digest();
  return timingSafeEqual(supplied, expected);
}

export function isCronDryRun(searchParams: URLSearchParams): boolean {
  const value = searchParams.get("dryRun");
  return value === "1" || value === "true";
}
