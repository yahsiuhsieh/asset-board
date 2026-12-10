// Loopback PostgREST test double. Only the ledger and month-close tables accept writes.
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

const assetId = "fixture-workflow";
const closedAssetId = "fixture-closed-target";
const asset = { id: assetId, name: "Workflow Duplex", type: "real-estate", value: 300000 };
const account = {
  id: "fixture-connection", asset_id: assetId, provider: "plaid", provider_item_id: "fixture-item",
  account_id: "fixture-checking", account_name: "Fixture Checking", account_type: "depository",
  account_subtype: "checking", institution_name: "Fixture Bank", institution_id: "fixture-bank",
  status: "active", last_four: "0001", connected_at: "2025-11-01", last_synced_at: new Date().toISOString(),
  raw_transactions_synced_start_date: "2025-11-01", raw_transactions_synced_end_date: "2026-02-28"
};
function raw(id, date, direction, amount, description) {
  return { id, provider: "plaid", provider_item_id: account.provider_item_id,
    provider_account_id: account.account_id, provider_transaction_id: id, bank_connection_id: account.id,
    account_name: account.account_name, posted_at: date, direction, amount, description, title: description, memo: null };
}
const tables = {
  real_estate_properties: [{
    asset_id: assetId, asset, address: "10 Fixture Lane", rental_status: "rented",
    purchased_at: "2025-12-01", purchase_price: 300000, current_market_value: 300000,
    cash_invested: 300000, monthly_rent: 2400, rent_match_tolerance: 0, monthly_mortgage: 0,
    remaining_mortgage_balance: 0, building_cost: 240000, land_cost: 60000, total_depreciation: 0
  }, {
    asset_id: closedAssetId,
    asset: { id: closedAssetId, name: "Z Fixture Garage", type: "real-estate", value: 50000 },
    address: "20 Fixture Lane", rental_status: "vacant", purchased_at: "2026-01-01",
    purchase_price: 50000, current_market_value: 50000, cash_invested: 50000,
    monthly_rent: 0, rent_match_tolerance: 0, monthly_mortgage: 0, remaining_mortgage_balance: 0,
    building_cost: 40000, land_cost: 10000, total_depreciation: 0
  }],
  real_estate_bank_connections: [account],
  real_estate_raw_bank_transactions: [
    raw("fixture-rent", "2025-12-05", "credit", 2400, "December tenant rent"),
    raw("fixture-debit", "2025-12-16", "debit", 142.18, "December utilities"),
    raw("fixture-closed-route", "2026-01-14", "debit", 47, "Shared water bill"),
    raw("fixture-local-rule", "2026-01-16", "debit", 53, "Local HOA payment"),
    raw("fixture-next-year", "2026-02-14", "debit", 89.37, "February utilities")
  ],
  real_estate_transaction_rules: [
    { id: "fixture-closed-rule", asset_id: closedAssetId, name: "Route shared water bill",
      contains_text: "Shared water", category: "utilities", is_active: true, target_amount: 47 },
    { id: "fixture-hoa-rule", asset_id: null, name: "Classify local HOA",
      contains_text: "Local HOA", category: "hoa", is_active: true, target_amount: 53 }
  ],
  real_estate_metric_snapshots: [],
  real_estate_monthly_reviews: [
    { id: "fixture-closed-review", asset_id: closedAssetId, review_month: "2026-01-01", closed_at: "2026-02-02T00:00:00Z", note: null }
  ],
  // A recorded transaction outside the report year must stay out of both totals and appendix.
  real_estate_property_transactions: [{
    id: "fixture-other-year", asset_id: assetId, bank_connection_id: account.id, raw_bank_transaction_id: "fixture-next-year",
    provider: "plaid", provider_transaction_id: "fixture-next-year", account_id: account.account_id, account_name: account.account_name,
    posted_at: "2026-02-14", direction: "debit", classification: "expense", category: "utilities",
    amount: 89.37, description: "February utilities", rent_period_month: null, note: null
  }, {
    id: "fixture-late-rent", asset_id: assetId, bank_connection_id: account.id, raw_bank_transaction_id: null,
    provider: "plaid", provider_transaction_id: "fixture-late-rent", account_id: account.account_id, account_name: account.account_name,
    posted_at: "2026-02-13", direction: "credit", classification: "rental_income", category: null,
    amount: 2375, description: "Late January rent", rent_period_month: "2026-01-01", note: null
  }]
};
const writable = new Set(["real_estate_monthly_reviews", "real_estate_property_transactions"]);

function matches(row, field, filter) {
  const separator = filter.indexOf(".");
  const value = filter.slice(separator + 1);
  switch (filter.slice(0, separator)) {
    case "eq": return row[field] === value;
    case "neq": return row[field] !== value;
    case "gte": return row[field] >= value;
    case "lte": return row[field] <= value;
    case "is": return value === "null" && row[field] == null;
    case "in": return value.slice(1, -1).split(",").includes(row[field]);
    default: throw new Error("Unsupported fixture filter " + field + "=" + filter);
  }
}

function filtered(rows, params) {
  for (const [field, filter] of params) {
    if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(field)) continue;
    if (field === "or") {
      const clauses = filter.slice(1, -1).split(/,(?![^()]*\))/);
      rows = rows.filter(row => clauses.some(clause => {
        const conditions = clause.startsWith("and(") ? clause.slice(4, -1).split(",") : [clause];
        return conditions.every(condition => {
          const separator = condition.indexOf(".");
          return matches(row, condition.slice(0, separator), condition.slice(separator + 1));
        });
      }));
    } else rows = rows.filter(row => matches(row, field, filter));
  }
  return rows;
}

createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  const name = url.pathname.replace(/^\/rest\/v1\//, "");
  const params = url.searchParams;
  try {
    if (req.method === "GET" && url.pathname === "/health") return res.end("AssetBoard workflow fixture");
    if (req.headers.apikey !== "fixture-only") {
      res.writeHead(403); return res.end();
    }
    if (req.method === "POST" && name === "rpc/assign_property_expense") {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks));
      if (body.p_source !== assetId || body.p_target !== closedAssetId || body.p_month !== "2026-01-01") {
        throw new Error("Unexpected fixture assignment.");
      }
      res.writeHead(400, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ code: "P0001", message: "Reopen this monthly review before changing transactions." }));
    }
    if (!Object.hasOwn(tables, name)) throw new Error("Unknown fixture table " + name);
    let rows = filtered(tables[name], params);
    if (req.method !== "GET") {
      if (!writable.has(name)) throw new Error("Read-only fixture table " + name);
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks));
      if (req.method === "PATCH") {
        rows.forEach(row => Object.assign(row, body));
      } else if (req.method === "POST" && params.has("on_conflict")) {
        const keys = params.get("on_conflict").split(",");
        rows = (Array.isArray(body) ? body : [body]).map(values => {
          if (values.asset_id !== assetId) throw new Error("Unexpected fixture property");
          let row = tables[name].find(item => keys.every(k => item[k] === values[k]));
          if (!row) { row = { id: randomUUID() }; tables[name].push(row); }
          return Object.assign(row, values);
        });
      } else throw new Error("Unsupported fixture write " + req.method);
    }
    const count = rows.length;
    const offset = Number(params.get("offset") ?? 0);
    rows = rows.slice(offset, offset + Number(params.get("limit") ?? count));
    const singular = req.headers.accept?.includes("vnd.pgrst.object");
    if (singular && rows.length !== 1) throw new Error("Expected one fixture row in " + name);
    res.writeHead(200, { "Content-Type": "application/json", "Content-Range": count ? `0-${rows.length-1}/${count}` : "*/0" });
    res.end(JSON.stringify(singular ? rows[0] : rows));
  } catch (error) {
    console.error(req.method, name, error.message);
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ message: error.message }));
  }
}).listen(3103, "127.0.0.1");
