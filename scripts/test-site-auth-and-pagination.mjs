import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import test from "node:test";
import { loadTs } from "./support/load-ts.mjs";

function loadModule(path, { require = createRequire(import.meta.url), ...globals } = {}) {
  return loadTs(path.slice(3), { globals, require });
}

test("the site verifies the cookie signature and its full 24-hour lifetime", async () => {
  let now = Date.UTC(2026, 0, 1);
  const env = { ASSETBOARD_SITE_PASSWORD: "fixture-password" };
  const auth = await loadModule("../lib/site-auth.ts", {
    ArrayBuffer, Uint8Array, TextEncoder, crypto: webcrypto,
    Date: { now: () => now }, process: { env }
  });
  const cookie = await auth.createSiteAuthCookieValue();
  assert.equal(await auth.verifySiteAuthCookie(cookie), true);
  env.ASSETBOARD_SITE_PASSWORD = "another-fixture-password";
  assert.equal(await auth.verifySiteAuthCookie(cookie), false);
  env.ASSETBOARD_SITE_PASSWORD = "fixture-password";
  now += 86_399_000;
  assert.equal(await auth.verifySiteAuthCookie(cookie), true);
  now += 1000;
  assert.equal(await auth.verifySiteAuthCookie(cookie), false);
});

test("login redirects preserve local paths and reject invalid path formats", async () => {
  const { getSafeSiteAuthRedirectPath } = await loadModule("../lib/site-auth.ts", { TextEncoder, URL });
  assert.equal(
    getSafeSiteAuthRedirectPath("/real-estate?reviewMonth=2026-06#monthly-review"),
    "/real-estate?reviewMonth=2026-06#monthly-review"
  );
  for (const path of ["real-estate", "//", "/\\", "/\t", "/\n"]) {
    assert.equal(getSafeSiteAuthRedirectPath(path), "/", JSON.stringify(path));
  }
});

test("cron routes require the configured bearer credential before calling a job", async () => {
  const env = { CRON_SECRET: "fixture-cron-secret" };
  const { isAuthorizedCronRequest } = loadTs("lib/cron-auth.ts", {
    globals: { process: { env } },
    require: createRequire(import.meta.url)
  });
  const authorization = { authorization: "Bearer fixture-cron-secret" };
  const request = new Request("https://example.invalid", { headers: authorization });
  assert.equal(isAuthorizedCronRequest(request), true);
  assert.equal(isAuthorizedCronRequest(new Request(request.url)), false);
  delete env.CRON_SECRET;
  assert.equal(isAuthorizedCronRequest(request), false);
});

test("review months validate the calendar month and preserve UTC date boundaries", () => {
  const { getMonthRange, parseMonthKey } = loadTs("lib/months.ts");
  assert.equal(parseMonthKey("2026-13"), null);
  assert.equal(parseMonthKey("2026-12-03"), null);
  assert.equal(parseMonthKey("2026-12-01"), "2026-12");
  assert.deepEqual({ ...getMonthRange("2024-02") }, { startDate: "2024-02-01", endDate: "2024-02-29" });
  assert.deepEqual({ ...getMonthRange("2026-12", 10) }, { startDate: "2026-11-21", endDate: "2027-01-10" });
});

test("report pagination reads the oldest rows even with a small database row limit", async () => {
  const { readAllRows } = await loadModule("../lib/supabase/server.ts");
  const source = Array.from({ length: 1500 }, (_, index) => index);
  const offsets = [];
  const query = {
    async range(from, to) {
      offsets.push(from);
      return { count: source.length, error: null, data: source.slice(from, Math.min(to + 1, from + 450)) };
    }
  };
  const rows = await readAllRows(query, "Could not load ledger");
  assert.deepEqual(Array.from(rows), source);
  assert.deepEqual(offsets, [0, 450, 900, 1350]);
  await assert.rejects(readAllRows({
    range: async () => ({ count: 10, error: null, data: [] })
  }, "Could not load ledger"), /incomplete result/);
});

test("all real estate server actions require a valid session before accessing data", async () => {
  const actions = await loadModule("../app/actions/real-estate.ts", {
    require(name) {
      if (name === "next/headers") return { cookies: async () => new Map() };
      if (name === "@/lib/site-auth") return { verifySiteAuthCookie: async () => false };
      if (name === "next/navigation") return { redirect(path) { throw new Error("Redirect to " + path); } };
      return {};
    }
  });
  const entries = Object.entries(actions);
  assert.ok(entries.length > 0);
  for (const [name, action] of entries) {
    await assert.rejects(action(), /Redirect to \/login/, name);
  }
});
