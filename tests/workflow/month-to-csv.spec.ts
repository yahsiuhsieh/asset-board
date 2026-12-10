import { readFile } from "node:fs/promises";
import { expect } from "@playwright/test";
import { test } from "../support/authenticated-test";
import { workflowOrigin } from "../support/local-environment";

test("find December rent, classify a debit, close the month and reconcile the annual CSV", async ({ page, baseURL }, testInfo) => {
  expect(baseURL).toBe(workflowOrigin);
  await page.goto("/real-estate/fixture-workflow/monthly-review?reviewMonth=2025-12&annualReportYear=2025");
  expect(await page.content()).not.toContain("Late January rent");
  expect(await page.content()).not.toContain("February utilities");
  await expect(page.getByRole("heading", { name: "Workflow Duplex", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Review month,/ })).toContainText("December 2025");
  const closeMonth = page.getByRole("button", { name: "Close December", exact: true });
  await expect(closeMonth).toBeDisabled();

  await test.step("Find the December rent in the cached bank credits", async () => {
    await page.getByRole("button", { name: "Find rent income" }).click();
    const dialog = page.getByRole("dialog", { name: "Find rent income" });
    await dialog.getByRole("button", { name: "Search bank credits" }).click();
    await expect(page.getByText("+$2,400.00", { exact: true }).first()).toBeAttached();
    await dialog.getByRole("button", { name: "Close dialog" }).click();
    await expect(page.getByText("Rent recorded for December", { exact: true })).toBeVisible();
  });

  await test.step("Assign the December debit to Utilities", async () => {
    await page.getByRole("button", { name: "Find transactions" }).click();
    const dialog = page.getByRole("dialog", { name: "Classify expenses" });
    await dialog.getByRole("button", { name: "Search bank debits" }).click();
    await dialog.getByText("Unclassified Transactions (1)").click();
    await expect(dialog.getByText("December utilities", { exact: true })).toBeVisible();
    await expect(dialog.getByText("$142.18", { exact: true })).toBeVisible();
    await dialog.getByLabel("Expense category").selectOption("utilities");
    await dialog.getByRole("button", { name: "Record Expense" }).click();
    await expect(page.getByText("−$142.18", { exact: true }).first()).toBeAttached();
    await dialog.getByRole("button", { name: "Close dialog" }).click();
  });

  await closeMonth.click();
  const status = page.getByRole("complementary", { name: "Month close" });
  await expect(status.getByText("Closed", { exact: true })).toBeVisible();
  await page.reload();
  await expect(status.getByText("Closed", { exact: true })).toBeVisible();
  await expect(page.getByText("+$2,400.00", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("−$142.18", { exact: true }).first()).toBeVisible();

  await test.step("Load only the selected month and keep rent assigned across months", async () => {
    const picker = page.getByRole("button", { name: /^Review month,/ });
    await picker.click();
    await page.getByRole("button", { name: "Next year" }).click();
    await page.getByRole("button", { name: "January 2026", exact: true }).click();
    await expect(picker).toHaveAccessibleName("Review month, January 2026");
    await expect(page).toHaveURL(/reviewMonth=2026-01&annualReportYear=2025/);
    await expect(page.getByText("+$2,375.00", { exact: true })).toBeVisible();
    await expect(page.getByText("Rent is $25 below target.", { exact: true })).toBeVisible();
    await expect(status.getByText("Closed", { exact: true })).toHaveCount(0);
    await picker.click();
    await page.getByRole("button", { name: "February 2026", exact: true }).click();
    await expect(picker).toHaveAccessibleName("Review month, February 2026");
    await expect(page.getByText("−$89.37", { exact: true })).toBeVisible();
    await expect(page.getByText("No rent recorded for February", { exact: true })).toBeVisible();
  });

  await page.goto("/real-estate/annual-report?year=2025");
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const file = await downloadEvent;
  expect(file.suggestedFilename()).toBe("assetboard-real-estate-2025-annual-report.csv");
  expect(await file.failure()).toBeNull();
  const csvPath = testInfo.outputPath(file.suggestedFilename());
  await file.saveAs(csvPath);
  // The fixture fields contain no commas, quotes or embedded newlines.
  const rows = (await readFile(csvPath, "utf8")).trimEnd().split(/\r?\n/).map(line => line.split(","));
  for (const [section, name] of [["Portfolio Summary", "total"], ["Property Summary", "Workflow Duplex"]]) {
    const index = rows.findIndex(row => row[0] === section);
    expect(index).toBeGreaterThanOrEqual(0);
    const headers = rows[index + 1], values = rows[index + 2];
    expect(values[0]).toBe(name);
    for (const [field, amount] of Object.entries({
      "rent collected": "2400.00", utilities: "142.18", "total operating expenses": "142.18",
      NOI: "2257.82", "cash flow after debt service": "2257.82", "exception count": "0"
    })) expect(values[headers.indexOf(field)], field).toBe(amount);
  }
  const appendix = rows.findIndex(row => row[0] === "Transaction Appendix");
  expect(appendix).toBeGreaterThanOrEqual(0);
  expect(rows.slice(appendix + 2).map(row => row.slice(0, 8))).toEqual([
    ["2025-12-05", "rental_income", "", "December tenant rent", "", "Fixture Checking", "2400.00", "Workflow Duplex"],
    ["2025-12-16", "expense", "utilities", "December utilities", "", "Fixture Checking", "142.18", "Workflow Duplex"]
  ]);
});

test("an expense rule for a closed property leaves the debit pending and other rules still run", async ({ page }) => {
  await page.goto("/real-estate/fixture-workflow/monthly-review?reviewMonth=2026-01");
  await page.getByRole("button", { name: "Find transactions" }).click();
  const dialog = page.getByRole("dialog", { name: "Classify expenses" });
  await dialog.getByRole("button", { name: "Search bank debits" }).click();
  await expect(dialog.getByText(/rules that target a closed month need manual classification/)).toBeVisible();
  await dialog.getByText("Unclassified Transactions (1)").click();
  await expect(dialog.getByText("Shared water bill", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await expect(page.getByText("−$53.00", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("1 to classify", { exact: true })).toBeVisible();
  await expect(page.getByText("−$53.00", { exact: true })).toBeVisible();
});
