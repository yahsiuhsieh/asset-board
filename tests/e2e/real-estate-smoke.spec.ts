import { readFile } from "node:fs/promises";

import { test } from "../support/authenticated-test";
import { expect, type Page } from "@playwright/test";

async function expectNoHorizontalOverflow(page: Page) {
  const result = await page.evaluate(() => {
    const root = document.documentElement;
    const viewportWidth = root.clientWidth;
    const offenders = Array.from(document.body.querySelectorAll("*"))
      .map((element) => {
        const rect = element.getBoundingClientRect();

        return {
          className:
            element instanceof HTMLElement ? element.className.toString() : "",
          tagName: element.tagName.toLowerCase(),
          text: (element.textContent ?? "").trim().slice(0, 80),
          left: Math.round(rect.left),
          right: Math.round(rect.right),
          width: Math.round(rect.width)
        };
      })
      .filter((rect) => rect.left < -2 || rect.right > viewportWidth + 2)
      .slice(0, 8);

    return {
      offenders,
      overflow: root.scrollWidth - root.clientWidth
    };
  });

  expect(
    result.overflow,
    `Horizontal overflow offenders: ${JSON.stringify(result.offenders, null, 2)}`
  ).toBeLessThanOrEqual(2);
}

test.describe("real estate browser smoke", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.clear();
    });
  });

  test("portfolio page links into property dashboard without layout overflow", async ({
    page, isMobile
  }) => {
    await page.goto("/real-estate?annualReportYear=2026");

    await expect(
      page.getByRole("heading", { name: "Property portfolio" })
    ).toBeVisible();
    await expect(page.getByText("Portfolio Value")).toBeVisible();
    await expect(page.getByText("$980,000")).toBeVisible();
    await expect(page.getByRole("link", { name: "Reports", exact: true })).toHaveAttribute("href", "/real-estate/annual-report?year=2026");
    await expect(page.getByRole("button", { name: "Property performance year, 2026 YTD" })).toBeVisible();

    const propertyCard = page.getByTestId("property-card-e2e-cedar-park-duplex");

    await expect(propertyCard).toContainText("Cedar Park Duplex");
    await expect(propertyCard.locator("details")).toHaveCount(0);
    await expect(propertyCard).toContainText("Rented");
    await expect(propertyCard).toContainText("Current Value");
    await expect(propertyCard).toContainText("YTD Cash Flow");
    await expect(propertyCard).toContainText("Expense ratio of rent collected");
    await expect(page.getByText("Estimated monthly NOI", { exact: false }).first()).toBeVisible();
    await expect(propertyCard).toContainText("Cap Rate");

    await expectNoHorizontalOverflow(page);
    await page
      .getByTestId("property-detail-link-e2e-cedar-park-duplex")
      .click();

    await expect(page).toHaveURL(/\/real-estate\/e2e-cedar-park-duplex/);
    await expect(page.getByTestId("property-detail-page")).toBeVisible();
    const propertyName = page.getByRole("heading", { name: /^Cedar Park Duplex/, level: 1 });
    await expect(propertyName).toHaveAccessibleName("Cedar Park Duplex — Performance");
    await expect(page).toHaveTitle("Performance — Cedar Park Duplex | AssetBoard");
    const titleSize = isMobile ? "38px" : "62px";
    await expect(propertyName).toHaveCSS("font-size", titleSize);
    await expect(
      page.getByTestId("property-detail-page").getByText("Current Value").first()
    ).toBeVisible();
    await expect(page.getByText("Performance Trends")).toBeVisible();
    const settings = page.getByRole("link", { name: "Property settings", exact: true });
    const hero = page.locator("section").filter({ has: propertyName });
    const height = await hero.evaluate(el => getComputedStyle(el).height);
    await expect(settings).toHaveText("");
    await expect(settings.locator("svg")).toBeVisible();
    const nav = page.getByRole("navigation", { name: "Property pages" });
    await hero.evaluate(element => { element.setAttribute("data-fixture-mounted", "true"); });
    await expect(nav.locator("a svg")).toHaveCount(3);
    await expect(page.locator("#monthly-review, #financial-details")).toHaveCount(0);
    await page.getByRole("link", { name: "Open monthly review" }).click();
    await expect(nav.getByRole("link", { name: "Monthly Review" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { name: "Monthly Review", exact: true })).toBeVisible();
    await expect(propertyName).toHaveAccessibleName("Cedar Park Duplex — Monthly Review");
    await expect(page).toHaveTitle("Monthly Review — Cedar Park Duplex | AssetBoard");
    await expect(hero).toHaveAttribute("data-fixture-mounted", "true");
    await expect(hero).toHaveCSS("height", height);
    await expect(propertyName).toHaveCSS("font-size", titleSize);
    await expect(settings).toHaveText("");
    await expect(settings.locator("svg")).toBeVisible();
    const picker = page.getByRole("button", { name: /^Review month,/ });
    await picker.click();
    const dialog = page.getByRole("dialog", { name: "Choose review month" });
    await expect(dialog.getByRole("button", { pressed: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(picker).toBeFocused();
    await picker.click();
    const shownYear = Number(await dialog.locator("strong").innerText());
    const stepYear = dialog.getByRole("button", { name: shownYear > 2026 ? "Previous year" : "Next year" });
    for (let step = 0; step < Math.abs(shownYear - 2026); step++) await stepYear.click();
    await dialog.getByRole("button", { name: "May 2026" }).press("ArrowRight");
    await expect(dialog.getByRole("button", { name: "June 2026" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(picker).toHaveAccessibleName("Review month, June 2026");
    await expect(page.getByRole("button", { name: "Reopen Month" })).toBeVisible();
    await expect(page.locator("#performance")).toHaveCount(0);
    await nav.getByRole("link", { name: "Financial Details" }).click();
    await expect(page).toHaveURL(/financial-details\?.*reviewMonth=2026-06/);
    await expect(page.locator("#monthly-review")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Financial Details", exact: true })).toBeVisible();
    await expect(propertyName).toHaveAccessibleName("Cedar Park Duplex — Financial Details");
    await expect(page).toHaveTitle("Financial Details — Cedar Park Duplex | AssetBoard");
    await expect(hero).toHaveCSS("height", height);
    await expect(propertyName).toHaveCSS("font-size", titleSize);
    await expect(settings).toHaveText("");
    await expect(settings.locator("svg")).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("open month offers read-only workflow entry points and an adaptive close card", async ({ page, isMobile }) => {
    await page.goto("/real-estate/e2e-cedar-park-duplex/monthly-review?reviewMonth=2099-01");
    if (!isMobile) await page.setViewportSize({ width: 883, height: 720 });
    const close = page.getByRole("complementary", { name: "Month close" });
    await expect(close.getByText("No debits to classify", { exact: true })).toBeVisible();
    await expect(close.getByRole("button", { name: "Close January" })).toBeDisabled();
    await expect(close).toHaveCSS("position", isMobile ? "static" : "sticky");
    if (!isMobile) {
      // With a shorter viewport the review has enough real content to reach the sticky inset.
      const height = await close.evaluate((card: HTMLElement) => card.offsetHeight);
      await page.setViewportSize({ width: 883, height: height + 32 });
      const interval = await close.evaluate(card => {
        const grid = card.parentElement!.getBoundingClientRect();
        const start = Math.ceil(grid.top + window.scrollY - 16) + 2;
        const end = Math.min(document.documentElement.scrollHeight - innerHeight, start + grid.height - card.clientHeight - 8);
        return { start, end };
      });
      expect(interval.end - interval.start).toBeGreaterThan(5);
      for (const offset of [interval.start, interval.end]) {
        await page.evaluate(y => window.scrollTo(0, y), offset);
        await expect.poll(async () => (await close.boundingBox())!.y).toBeCloseTo(16, 0);
      }
      await page.setViewportSize({ width: 883, height: 720 });
    }
    const writes: string[] = [];
    page.on("request", request => { if (request.method() === "POST") writes.push(request.url()); });
    for (const [trigger, title] of [
      ["View coverage", "January 2099 bank coverage"], ["Find rent income", "Find rent income"], ["Find transactions", "Classify expenses"]
    ]) {
      const opener = page.getByRole("button", { name: trigger, exact: true });
      await opener.click();
      const modal = page.getByRole("dialog", { name: title, exact: true });
      await expect(modal).toBeVisible();
      if (trigger === "View coverage") {
        await expect(modal.getByRole("button", { name: "Check & Sync" })).toBeEnabled();
        await expect(modal).not.toContainText("in bank settings to retrieve");
      }
      await expect(modal.getByRole("button", { name: "Close dialog" })).toBeFocused();
      await expectNoHorizontalOverflow(page);
      await page.keyboard.press("Escape");
      await expect(opener).toBeFocused();
    }
    await close.getByText("Add close note").click();
    await expect(close.getByRole("textbox", { name: "Close note" })).toBeVisible();
    expect(writes).toEqual([]);
  });

  test("performance year filters both charts and month previews preserve the selection", async ({ page, isMobile }) => {
    await page.goto("/real-estate/e2e-cedar-park-duplex?annualReportYear=2025&performanceYear=2026");
    const chart = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Monthly net cash flow", exact: true }) });
    const months = chart.locator("[data-month]");
    await expect(months).toHaveCount(12);
    const scroller = chart.locator('svg[aria-label="Monthly cash flow history"]').locator("..");
    await expect.poll(() => scroller.evaluate(el => el.scrollWidth > el.clientWidth + 2)).toBe(isMobile);
    const axis = chart.locator('svg[aria-label="Cash flow amount axis"]');
    const axisLeft = (await axis.boundingBox())!.x;
    const chartOffset = () => scroller.evaluate(el =>
      el.getBoundingClientRect().top - el.closest("article")!.querySelector("h3")!.getBoundingClientRect().bottom);
    const closedOffset = await chartOffset();
    if (isMobile) expect(closedOffset).toBeLessThan(72);
    const selected = chart.locator('[aria-pressed="true"]');
    for (const month of await months.all()) {
      await month.scrollIntoViewIfNeeded();
      await month.focus();
      const tip = chart.getByRole("tooltip");
      await expect(tip).toBeVisible();
      if (isMobile) {
        expect((await axis.boundingBox())!.x).toBeCloseTo(axisLeft);
        expect(await chartOffset()).toBeCloseTo(closedOffset);
      }
      await expect(tip.locator("dt")).toHaveText(["Rent income", "Expenses", "Net cash flow"]);
      await expect(selected).toHaveAttribute("data-month", "2026-12");
      await expect.poll(() => chart.evaluate(el => {
        const bubble = el.querySelector('[role="tooltip"]')!.getBoundingClientRect();
        const bar = el.querySelector('[data-month]:focus')!.getBoundingClientRect();
        const cursor = el.querySelector('circle')!.getBoundingClientRect();
        return { clear: [bar, cursor].every(r => bubble.bottom <= r.top || bubble.top >= r.bottom ||
          bubble.right <= r.left + 1 || bubble.left >= r.right - 1), visible: bubble.left >= 0 && bubble.right <= innerWidth };
      })).toEqual({ clear: true, visible: true });
    }
    const september = chart.getByRole("button", { name: "September 2026" });
    if (isMobile) await september.tap();
    else await september.click();
    await expect(september).toHaveAttribute("aria-pressed", "true");
    await expect(september).toHaveCSS("outline-style", "none");
    await expect(september).toHaveCSS("stroke", "none");
    await expect(september).toHaveCSS("box-shadow", "none");
    if (!isMobile) {
      const zeroAndGrid = chart.locator("svg line");
      const plotLines = await zeroAndGrid.evaluateAll(lines => lines.map(line => line.getBoundingClientRect().y));
      const plotCenter = (Math.min(...plotLines) + Math.max(...plotLines)) / 2;
      await expect.poll(async () => {
        const box = await chart.getByRole("tooltip").boundingBox();
        return box ? Math.abs(box.y + box.height / 2 - plotCenter) : Infinity;
      }).toBeLessThan(2);
    }
    await september.press("ArrowLeft");
    const august = chart.getByRole("button", { name: "August 2026" });
    await expect(august).toBeFocused();
    await expect(august.locator("..").locator("text")).toHaveCSS("text-decoration-line", "underline");
    await months.first().press("Enter");
    await expect(months.first()).toHaveAttribute("aria-pressed", "true");
    await expect(chart.getByText("Mortgage payment")).toBeVisible();
    const trigger = page.getByRole("button", { name: "Property performance year, 2026", exact: true });
    const valueChart = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Value, Mortgage & Equity" }) });
    const valuePoints = valueChart.getByRole("button", { name: /Value, mortgage and equity on/ });
    await valuePoints.last().focus();
    await expect(valueChart.getByRole("tooltip").locator("dt")).toHaveText(["Current Value", "Mortgage Balance", "Equity"]);
    await valuePoints.last().press("ArrowLeft");
    await expect(valuePoints.nth(await valuePoints.count() - 2)).toBeFocused();
    const guide = valueChart.locator('svg line[aria-hidden="true"]');
    await expect(guide).toHaveCount(1);
    if (isMobile) {
      await valuePoints.first().tap();
      const initialX = await guide.getAttribute("x1");
      const first = (await valuePoints.first().boundingBox())!;
      const last = (await valuePoints.last().boundingBox())!;
      const y = first.y + first.height / 2;
      const session = await page.context().newCDPSession(page);
      await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: first.x + first.width / 2, y }] });
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: last.x + last.width / 2, y }] });
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await session.detach();
      await expect(guide).not.toHaveAttribute("x1", initialX!);
      await expect(valuePoints.last()).toHaveAttribute("aria-describedby", /.+/);
    }
    await trigger.click();
    await page.getByRole("menuitemradio", { name: "2025" }).click();
    await expect(page).toHaveURL(/performanceYear=2025/);
    await expect(months).toHaveCount(1);
    await expect(selected).toHaveAttribute("data-month", "2025-12");
    await expect(page.getByText("No value history for 2025.")).toBeVisible();
    await page.reload();
    await expect(selected).toHaveAttribute("data-month", "2025-12");
    await expectNoHorizontalOverflow(page);
  });

  test("monthly review follows the performance charts only when the sidebar fits", async ({ page, isMobile }) => {
    await page.emulateMedia({ colorScheme: isMobile ? "light" : "dark" });
    await page.goto("/real-estate/e2e-cedar-park-duplex?reviewMonth=2026-06&annualReportYear=2025&performanceYear=2026");
    const summary = page.getByRole("region", { name: "Monthly review summary" });
    const trends = page.getByRole("heading", { name: "Performance Trends" });
    const year = page.getByRole("button", { name: /^Property performance year,/ });
    await expect(year).toHaveText("Year 2026");
    const titleBox = await trends.boundingBox();
    const yearBox = await year.boundingBox();
    expect(Math.abs(yearBox!.x - (titleBox!.x + titleBox!.width) - 12)).toBeLessThan(2);
    await year.press("ArrowDown");
    await page.getByRole("menuitemradio", { name: "2026" }).press("End");
    await page.getByRole("menuitemradio", { name: "2025" }).press("Enter");
    await expect(year).toHaveText("Year 2025");
    await expect(summary.getByText("Jun 2026")).toBeVisible();
    await year.click();
    await page.getByRole("menuitemradio", { name: "2026" }).click();
    await expect(year).toHaveText("Year 2026");

    if (isMobile) {
      await expect(summary).toHaveCSS("position", "static");
      const cash = await page.getByRole("heading", { name: "Monthly net cash flow", exact: true }).boundingBox();
      const capital = await page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Value, Mortgage & Equity" }) }).boundingBox();
      const card = await summary.boundingBox();
      expect(cash!.y).toBeLessThan(capital!.y);
      expect(card!.y).toBeGreaterThan(capital!.y + capital!.height);
      return;
    }

    await expect(summary).toHaveCSS("position", "sticky");
    const charts = page.locator("#performance");
    const deck = await charts.boundingBox();
    const card = await summary.boundingBox();
    const end = deck!.y + deck!.height + await page.evaluate(() => scrollY);
    for (const offset of [end - card!.height - 190, end - card!.height - 40]) {
      await page.evaluate(y => window.scrollTo(0, y), offset);
      await expect.poll(async () => (await summary.boundingBox())!.y).toBeCloseTo(16, 0);
    }
    await expect(summary.getByRole("link", { name: "Open monthly review" })).toHaveAttribute("href", /monthly-review\?.*reviewMonth=2026-06/);

    await page.setViewportSize({ width: 1200, height: 420 });
    const report = summary.getByRole("button", { name: /Annual Report/ });
    await report.click();
    await expect(summary).toHaveCSS("position", "static");
    const issues = summary.locator("#property-annual-report-issues");
    await issues.evaluate(el => el.scrollIntoView({ block: "end" }));
    const bottom = await issues.boundingBox();
    expect(bottom!.y + bottom!.height).toBeLessThanOrEqual(421);
    await report.click();
    await expect(summary).toHaveCSS("position", "sticky");
  });

  test("performance and both month close states use the same sticky boundaries", async ({ page, isMobile }) => {
    test.skip(isMobile, "This check sets its own viewport sizes.");
    for (const [path, label] of [
      ["?performanceYear=2026", "Monthly review summary"],
      ["/monthly-review?reviewMonth=2099-01", "Month close"],
      ["/monthly-review?reviewMonth=2026-06", "Month close"]
    ]) {
      await page.setViewportSize({ width: 781, height: 800 });
      await page.goto("/real-estate/e2e-cedar-park-duplex" + path);
      const sidebar = page.getByRole(label === "Month close" ? "complementary" : "region", { name: label, exact: true });
      await expect(sidebar).toHaveCSS("position", "sticky");
      await expect(sidebar).toHaveCSS("top", "16px");
      const valueChart = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Value, Mortgage & Equity" }) });
      if (label === "Monthly review summary") {
        const chart = (await valueChart.boundingBox())!;
        expect((await sidebar.boundingBox())!.x).toBeGreaterThan(chart.x + chart.width);
      }
      if (label === "Month close") {
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        const gaps = await sidebar.evaluate(card => {
          const ledger = card.previousElementSibling!;
          const contentBottom = Math.max(ledger.getBoundingClientRect().bottom, card.getBoundingClientRect().bottom);
          return {
            belowCards: card.parentElement!.getBoundingClientRect().bottom - contentBottom,
            scrollableTail: window.scrollY > 0 ? document.documentElement.clientHeight - contentBottom : 0
          };
        });
        expect(Math.abs(gaps.belowCards)).toBeLessThanOrEqual(1);
        expect(gaps.scrollableTail).toBeLessThanOrEqual(49); // 48px page padding plus rounding.
      }
      const height = await sidebar.evaluate((card: HTMLElement) => card.offsetHeight);
      await page.setViewportSize({ width: 781, height: height + 31 });
      await expect(sidebar).toHaveCSS("position", "static");
      await page.setViewportSize({ width: 781, height: height + 32 });
      await expect(sidebar).toHaveCSS("position", "sticky");
      await page.setViewportSize({ width: 780, height: 800 });
      await expect(sidebar).toHaveCSS("position", "static");
      if (label === "Monthly review summary") {
        const chart = (await valueChart.boundingBox())!;
        expect((await sidebar.boundingBox())!.y).toBeGreaterThan(chart.y + chart.height);
      }
      await expectNoHorizontalOverflow(page);
    }
  });

  test("year menu selects a period and Financial Details has no YTD controls", async ({ page }) => {
    await page.goto("/real-estate?annualReportYear=2026");
    await expect(page.getByLabel("Portfolio summary").getByText("Estimated monthly cash flow")).toBeVisible();
    const trigger = page.getByRole("button", { name: /Property performance year/ });
    const selected = page.getByRole("menuitemradio", { name: "2026" });
    await trigger.press("ArrowDown");
    await expect(selected).toBeFocused();
    await expect(selected).toHaveAttribute("aria-checked", "true");
    await selected.press("Escape");
    await expect(trigger).toBeFocused();

    await trigger.click();
    await page.getByRole("heading", { name: "Properties", exact: true }).click();
    await expect(page.getByRole("menu")).toHaveCount(0);
    await trigger.press("Enter");
    await selected.press("End");
    await page.getByRole("menuitemradio", { name: "2025" }).press("Enter");
    await expect(trigger).toHaveText("2025 YTD");
    const missingRatio = page.getByRole("button", { name: "Round Rock Townhome expense ratio info" });
    await expect(missingRatio).toHaveText("—");
    await missingRatio.click();
    await expect(page.getByRole("tooltip")).toHaveText("Requires rent collected during the selected report period.");
    await page.keyboard.press("Escape");
    const details = page.getByTestId("property-detail-link-e2e-cedar-park-duplex");
    await expect(details).toHaveAttribute("href", "/real-estate/e2e-cedar-park-duplex?annualReportYear=2025");
    await details.click();
    await page.getByRole("link", { name: "Financial Details", exact: true }).click();
    const financials = page.getByRole("heading", { name: "Financial Details", exact: true }).locator("xpath=ancestor::section[1]");
    await expect(financials).toBeVisible();
    await expect(financials).not.toContainText(/YTD|2025 totals/i);
    await expect(financials.getByRole("button", { name: "Estimated monthly cash flow info" })).toBeVisible();
    await expect(financials.getByRole("button", { name: "Estimated monthly NOI info" })).toBeVisible();
    await expect(financials.getByRole("button", { name: "Expense ratio of target rent info" })).toBeVisible();
    await expect(financials.getByRole("combobox")).toHaveCount(0);
    await expect(financials.getByRole("button", { name: "Recorded expenses info" })).toBeVisible();
    await expect(financials.getByRole("button", { name: / info$/ })).toHaveCount(15);
    await expect(financials.getByText("$205,000", { exact: true })).toBeVisible();
    const annualNOI = financials.getByRole("button", {name: "Annualized net operating income info"});
    await annualNOI.click();
    const description = financials.getByRole("tooltip");
    await expect(description).toBeVisible();
    const icon = (await annualNOI.locator("svg").boundingBox())!;
    const box = (await description.boundingBox())!;
    const viewport = await page.evaluate(() => document.documentElement.clientWidth);
    if (viewport - icon.x - icon.width >= 144) {
      expect(box.x).toBeGreaterThan(icon.x + icon.width);
      expect(box.y).toBeLessThan(icon.y + icon.height);
      expect(box.y + box.height).toBeGreaterThan(icon.y);
    }
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport);
    await page.keyboard.press("Escape");
    await financials.getByRole("button", {name: "Current value info", exact:true}).click();
    await expect(description).toHaveText("Latest stored market value for this property.");
    const slack = await description.evaluate(tip => {
      const range = document.createRange();
      range.selectNodeContents(tip.querySelector("p")!);
      const textRight = range.getBoundingClientRect().right;
      const style = getComputedStyle(tip);
      return tip.getBoundingClientRect().right - textRight - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth);
    });
    // A single-line description should occupy the full content width.
    if (viewport >= 980) expect(Math.abs(slack)).toBeLessThan(2);
    await page.keyboard.press("Escape");
    const benchmark = financials.getByRole("button", { name: "Cap rate info" });
    await benchmark.click();
    await expect(financials.getByRole("tooltip")).toContainText("Annualized net operating income divided by current property value.");
    await expect(financials.getByRole("tooltip")).toContainText("Cap rate benchmark");
    await page.keyboard.press("Escape");
    await expect(financials.getByRole("tooltip")).toHaveCount(0);
    await page.getByRole("button", { name: /Switch to (light|dark) mode/ }).click();
    await expect(financials.getByRole("button", { name: "Location settings" })).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
  });

  test("portfolio cards stretch together only while side by side", async ({ page }) => {
    await page.goto("/real-estate");
    const properties = page.getByRole("heading", { name: "Properties", exact: true }).locator("xpath=ancestor::section[1]");
    const performance = page.getByRole("heading", { name: "Portfolio performance" }).locator("xpath=ancestor::section[1]");
    for (const width of [1440, 951, 950, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const left = await properties.boundingBox();
      const right = await performance.boundingBox();
      if (!left || !right) throw new Error("The portfolio cards must be visible.");
      if (width > 950) {
        expect(right.x).toBeGreaterThan(left.x + left.width);
        expect(right.y).toBeCloseTo(left.y, 0);
        expect(right.height).toBeCloseTo(left.height, 0);
      } else {
        expect(left.y).toBeGreaterThan(right.y + right.height);
        for (const card of [properties, performance]) {
          const [actual, intrinsic] = await card.evaluate((element) => {
            const height = element.getBoundingClientRect().height;
            element.style.height = "max-content";
            const contentHeight = element.getBoundingClientRect().height;
            element.style.removeProperty("height");
            return [height, contentHeight];
          });
          expect(actual).toBeCloseTo(intrinsic, 0);
        }
      }
    }
  });

  test("property rows preview on hover and open from a metric or from empty space", async ({ page, isMobile }) => {
    await page.goto("/real-estate?annualReportYear=2025");
    const townhome = page.getByTestId("property-card-e2e-round-rock-townhome");
    const initialColor = await townhome.evaluate(row => getComputedStyle(row).backgroundColor);
    if (!isMobile) {
      const rowTop = await townhome.evaluate(row => row.getBoundingClientRect().top + scrollY);
      await townhome.hover();
      await expect(townhome).toHaveCSS("background-color", "rgb(228, 238, 251)");
      expect(await townhome.evaluate(row => row.getBoundingClientRect().top + scrollY)).toBeCloseTo(rowTop, 0);
      const location = page.getByText("Round Rock Townhome · Round Rock, TX");
      await expect(location).toBeVisible();
      await page.getByRole("heading", { name: "Properties", exact: true }).hover();
      await expect(townhome).toHaveCSS("background-color", initialColor);
      await expect(location).toBeVisible();
    }
    const metric = townhome.getByText("YTD Cash Flow", { exact: true }).locator("..");
    await metric.scrollIntoViewIfNeeded();
    const bounds = (await metric.boundingBox())!;
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    if (isMobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await expect(page).toHaveURL(/round-rock-townhome\?annualReportYear=2025$/);
    await expect(page.getByRole("img", { name: /Aerial view/ })).toHaveCount(0);

    await page.goBack();
    await page.getByTestId("property-card-e2e-cedar-park-duplex").click({ position: { x: 3, y: 4 } });
    await expect(page).toHaveURL(/cedar-park-duplex\?annualReportYear=2025$/);
  });

  test("aerial price matches current value for both report years", async ({ page }) => {
    for (const year of ["2026", "2025"]) {
      await page.goto("/real-estate/e2e-cedar-park-duplex?annualReportYear=" + year + "&performanceYear=" + year);
      const aerial = page.getByRole("img", { name: "Aerial view of Cedar Park Duplex" });
      await expect(aerial).toBeVisible();
      const currentValue = await page.getByRole("region", { name: "Property metrics" })
        .getByText("Current Value", { exact: true }).locator("..").locator("strong").innerText();
      const hero = page.locator("section").filter({ has: aerial });
      const label = hero.getByText(currentValue, { exact: true });
      await expect(label).toBeVisible();
      const tag = (await label.boundingBox())!;
      const image = (await aerial.boundingBox())!;
      const name = (await hero.getByRole("heading").boundingBox())!;
      // The fixture parcel is at 63% x and 40% y in the focal-point crop.
      expect(tag.x + tag.width / 2).toBeCloseTo(image.x + image.width * 0.63, 0);
      expect(tag.y + tag.height + 12).toBeCloseTo(image.y + image.height * 0.4, 0);
      expect(tag.y).toBeGreaterThanOrEqual(image.y);
      expect(tag.y + tag.height <= name.y || tag.x >= name.x + name.width).toBeTruthy();
    }
  });

  test("property navigation, property form and theme work with a keyboard", async ({ page, isMobile }) => {
    await page.goto("/real-estate?annualReportYear=2026");
    const townhome = page.getByRole("link", { name: "View Round Rock Townhome details" });
    await page.getByRole("link", { name: "View Cedar Park Duplex details" }).press("Tab");
    await expect(townhome).toBeFocused();
    await expect(page.getByText("Round Rock Townhome · Round Rock, TX")).toBeVisible();
    await expect(page.getByTestId("property-card-e2e-round-rock-townhome")).toHaveCSS("background-color", "rgb(228, 238, 251)");
    await townhome.press("Enter");
    await expect(page).toHaveURL(/round-rock-townhome\?annualReportYear=2026$/);
    await page.goBack();
    const add = page.getByRole("button", { name: "Add property", exact: true });
    await add.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Add property" });
    const newPropertyName = dialog.getByLabel("Property name");
    await expect(newPropertyName).toBeVisible();
    if (isMobile) {
      await expect(newPropertyName).toHaveCSS("font-size", "16px");
      expect((await newPropertyName.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(add).toBeFocused();

    const theme = page.getByRole("button", { name: /Switch to (light|dark) mode/ });
    const nextTheme = (await theme.getAttribute("aria-label"))?.includes("dark") ? "dark" : "light";
    await theme.press("Enter");
    await expect(page.locator("html")).toHaveClass(new RegExp(nextTheme));
    expect(await page.evaluate(() => localStorage.getItem("assetboard-theme"))).toBe(nextTheme);
    await expectNoHorizontalOverflow(page);
  });

  test("monthly ledger disclosures share one selection across rent and expenses", async ({ page }) => {
    await page.goto("/real-estate/e2e-cedar-park-duplex/monthly-review?reviewMonth=2026-06");
    const rows = page.locator('details[name="monthly-ledger-e2e-cedar-park-duplex"]');
    await expect(rows).toHaveCount(2);
    await rows.first().locator("summary").press("Enter");
    await expect(rows.first()).toHaveAttribute("open", "");
    await rows.last().locator("summary").press("Space");
    await expect(rows.first()).not.toHaveAttribute("open", "");
    await expect(rows.last()).toHaveAttribute("open", "");
    await page.getByRole("button", { name: /^Review month,/ }).click();
    await page.getByRole("button", { name: "May 2026", exact: true }).click();
    await expect(page).toHaveURL(/reviewMonth=2026-05/);
    await expect(rows.locator("summary")).toHaveCount(2);
    await expect(page.locator("details[name][open]")).toHaveCount(0);
  });

  test("portfolio performance adapts the same annual figures for desktop and mobile", async ({ page, isMobile }) => {
    await page.goto("/real-estate/annual-report?year=2026");
    await page.getByRole("button", { name: "Portfolio Performance", exact: true }).click();
    const chapter = page.getByRole("region", { name: "Portfolio Performance", exact: true });
    const expenses = chapter.getByRole("table", { name: "Expense category breakdown" });
    const properties = chapter.getByRole("table", { name: "Property NOI and cash flow" });
    await expect(expenses.getByRole("row", { name: /Maintenance/ })).toBeVisible();
    await expect(properties.getByRole("row", { name: /Cedar Park Duplex/ })).toBeVisible();
    await expect(properties.getByRole("row", { name: /Round Rock Townhome/ })).toBeVisible();
    await expect(chapter.getByText("+$13,874.40", { exact: true })).toBeVisible();
    await expect(expenses.getByRole("columnheader", { name: "Share", exact: true })).toBeVisible();
    const figure = chapter.getByText("Total", { exact: true }).locator("../..");
    if (isMobile) {
      await expect(figure).toHaveCSS("background-image", "none");
      const strip = await figure.evaluate(el => {
        const style = getComputedStyle(el, "::after");
        return { image: style.backgroundImage, width: parseFloat(style.width), available: el.clientWidth };
      });
      expect(strip.image).toContain("linear-gradient");
      expect(strip.width).toBeCloseTo(strip.available, 0);
    } else {
      await expect(figure).toHaveCSS("background-image", /conic-gradient/);
    }
    await expectNoHorizontalOverflow(page);
  });

  test("annual report preview downloads CSV", async ({ page, isMobile }) => {
    await page.goto("/real-estate/annual-report?year=2026");

    await expect(
      page.getByRole("heading", { name: "Annual report", exact: true })
    ).toBeVisible();
    const nav = page.getByRole("navigation", { name: "Report chapters" });
    await expect(nav.getByRole("button")).toHaveCount(5);
    const report = page.getByTestId("annual-report-document");
    await expect(report).toContainText("2026 reporting period");
    const first = report.getByRole("button", { name: /Cedar Park Duplex/ });
    const second = report.getByRole("button", { name: /Round Rock Townhome/ });
    await expect(first).toHaveAttribute("aria-expanded", "true");
    await expect(first).toContainText("Cash flow after debt");
    await expect(second).toContainText("Cash flow after debt");
    const card = report.getByRole("article").filter({ has: page.getByRole("button", { name: /Cedar Park Duplex/ }) });
    const details = card.getByRole("button", { name: "Property details" });
    await expect(details).toHaveAttribute("aria-expanded", "false");
    await details.press("Enter");
    await expect(card.getByText("Parcel", { exact: true })).toBeVisible();
    await details.press("Space");
    await expect(card.getByText("Parcel", { exact: true })).toBeHidden();
    const ledger = card.getByText("Rent collected", { exact: true }).locator("..").locator("..");
    const edges = await ledger.locator("div").evaluateAll(rows => rows.map(row => ({
      label: row.querySelector("dt")!.getBoundingClientRect().left,
      amount: row.querySelector("dd")!.getBoundingClientRect().right
    })));
    expect(edges).toHaveLength(5);
    expect(edges[4].label).toBeCloseTo(edges[0].label, 0);
    expect(edges[4].amount).toBeCloseTo(edges[0].amount, 0);
    await second.press("Enter");
    await expect(first).toHaveAttribute("aria-expanded", "false");
    await expect(second).toHaveAttribute("aria-expanded", "true");
    await nav.getByRole("button", { name: "Executive Summary" }).click();
    const summary = report.getByRole("region", { name: "Executive Summary" });
    await expect(summary.locator("dt")).toHaveCount(10);
    await summary.getByRole("button", { name: /Review issues/ }).press("Enter");
    await expect(report.getByRole("region", { name: "Data Readiness" })).toBeVisible();
    await nav.getByRole("button", { name: "Property Scorecards" }).click();
    await expect(second).toHaveAttribute("aria-expanded", "true");
    await second.press("Space");
    await expect(second).toHaveAttribute("aria-expanded", "false");
    for (const name of await nav.getByRole("button").allTextContents()) {
      const button = nav.getByRole("button", { name, exact: true });
      if (isMobile) await button.tap();
      else await button.click();
      const chapter = report.getByRole("region", { name, exact: true });
      await expect(chapter).toBeVisible();
      if (isMobile) {
        const heading = chapter.getByRole("heading", { level: 2 });
        await expect.poll(async () => Math.abs(((await heading.boundingBox())?.y ?? Infinity) - 29)).toBeLessThan(3);
      }
      if (isMobile && name === "Portfolio Performance") {
        await chapter.getByRole("button", { name: "By property", exact: true }).tap();
        const ratios = chapter.getByText(/of rent collected$/);
        await expect(ratios).toHaveCount(2);
        for (const ratio of await ratios.all()) {
          await expect(ratio.locator("..")).toHaveCSS("flex-direction", "column");
        }
      }
      await expectNoHorizontalOverflow(page);
    }
    if (isMobile) {
      const viewport = page.viewportSize()!;
      await page.setViewportSize({ ...viewport, width: 320 });
      await nav.getByRole("button", { name: "Transaction Appendix" }).tap();
      const appendix = report.getByRole("region", { name: "Transaction Appendix" });
      const firstRow = appendix.locator("tbody tr").first();
      const sizes = await firstRow.evaluate((row: HTMLTableRowElement) => {
        row.cells[3].textContent = "Westfield Garden Residences Building Twelve";
        return [...row.cells].map(cell => {
          const bounds = cell.getBoundingClientRect();
          return { width: bounds.width, bottom: bounds.bottom, top: bounds.top };
        });
      });
      expect(sizes[0].width).toBeGreaterThan(100);
      expect(sizes[1].width).toBeGreaterThan(100);
      expect(sizes[3].bottom).toBeLessThanOrEqual(sizes[0].top);
      await expectNoHorizontalOverflow(page);
      await page.setViewportSize(viewport);
    }
    await page.emulateMedia({ media: "print" });
    await expect(report.getByRole("region", { name: "Executive Summary" })).toBeVisible();
    await expect(report.getByText("Property & ownership").first()).toBeVisible();
    await expect(report.getByText("Property & ownership").last()).toBeVisible();
    await expect(page.getByRole("banner")).toBeHidden();
    await expect(nav).toBeHidden();
    await expect(report.getByRole("heading", { name: "Annual report", level: 1 })).toHaveCSS("font-size", "36px");
    await expect(report.getByTestId("annual-report-preview-csv-button")).toBeHidden();
    await expect(report.getByRole("button", { name: "Print / Save PDF" })).toBeHidden();
    await expect(report.getByRole("heading", { name: "By category", exact: true })).toBeVisible();
    await expect(report.getByRole("heading", { name: "By property", exact: true })).toBeVisible();
    await expect(report.getByRole("table", { name: "Expense category breakdown" })).toBeVisible();
    await page.emulateMedia({ media: "screen" });

    const downloadPromise = page.waitForEvent("download");

    await page.getByTestId("annual-report-preview-csv-button").click();

    const download = await downloadPromise;

    expect(download.suggestedFilename()).toBe(
      "assetboard-real-estate-2026-annual-report.csv"
    );

    const downloadPath = await download.path();

    expect(downloadPath).toBeTruthy();

    const csv = await readFile(downloadPath!, "utf8");

    expect(csv).toContain("Portfolio Summary");
    expect(csv).toContain("Property Summary");
    expect(csv).toContain("Transaction Appendix");
    expect(csv).toContain("Cedar Park Duplex");
    expect(csv).toContain("Round Rock Townhome");
    await expectNoHorizontalOverflow(page);
  });

  test("overview switches asset classes using fixture holdings", async ({ page }) => {
    await page.goto("/");
    const selector = page.getByRole("group", { name: "Select asset class" });
    await expect(page.getByText("$575,000", { exact: true })).toBeVisible();
    await expect(page.getByText("$1,202,000", { exact: true })).toBeVisible();
    await expect(page.getByText("$627,000", { exact: true })).toBeVisible();
    for (const [label, title, value] of [
      ["Stocks", "Stock holdings", "$84,000"],
      ["Crypto", "Crypto holdings", "$27,000"],
      ["Vehicles", "Vehicles", "$20,000"]
    ]) {
      const button = selector.getByRole("button", { name: new RegExp(label) });
      await button.press("Enter");
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByRole("table", { name: title }).getByText(value)).toBeVisible();
      await expect(page.getByText("Sample data", { exact: true })).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }
    await selector.getByRole("button", { name: /Real estate/ }).click();
    await expect(page.getByRole("link", { name: "Performance", exact: true })).toHaveCount(2);
    await page.getByRole("link", { name: "Monthly Review", exact: true }).first().click();
    await expect(page).toHaveURL(/monthly-review/);
  });

  test("header navigation connects the four main pages", async ({ page }) => {
    // An open drawer preference from an older version must not obscure the page.
    await page.addInitScript(() => localStorage.setItem("assetboard-sidebar-open", "true"));
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    const banner = page.getByRole("banner");
    const viewportWidth = page.viewportSize()!.width;
    const expectedFontSize = Math.min(44, Math.max(32, viewportWidth * 0.035));
    const topGap = viewportWidth <= 760 ? 20 : 32;
    const gutter = Math.min(52, Math.max(16, viewportWidth * 0.03));
    const leftEdge = Math.max(gutter, (viewportWidth - 1240) / 2);
    await expect(nav.getByRole("link")).toHaveCount(4);
    await expect(page.getByRole("button", { name: /sidebar/i })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
    for (const [label, heading] of [
      ["Portfolio", "Property portfolio"], ["Reports", "Annual report"],
      ["Rules", "Transaction rules"], ["Overview", "Household overview"]
    ]) {
      const link = nav.getByRole("link", { name: label, exact: true });
      await link.press("Enter");
      const title = page.getByRole("heading", { name: heading, exact: true, level: 1 });
      await expect(title).toBeVisible();
      await expect(link).toHaveAttribute("aria-current", "page");
      await expect(banner.getByRole("button", { name: /Switch to (dark|light) mode/ })).toBeVisible();
      await expect(title).toHaveCSS("font-weight", "620");
      const fontSize = await title.evaluate(element => parseFloat(getComputedStyle(element).fontSize));
      expect(Math.abs(fontSize - expectedFontSize)).toBeLessThan(0.1);
      const titleBox = (await title.boundingBox())!;
      const bannerBox = (await banner.boundingBox())!;
      expect(Math.abs(titleBox.x - leftEdge)).toBeLessThanOrEqual(1);
      expect(Math.abs(titleBox.y - bannerBox.y - bannerBox.height - topGap)).toBeLessThanOrEqual(1);
      await expectNoHorizontalOverflow(page);
    }
  });

  test("property settings routes and pickers work without submitting financial actions", async ({ page, isMobile }) => {
    const writes: string[] = [];
    await page.route("**/real-estate/**", route => {
      if (route.request().method() === "POST") {
        writes.push(route.request().url());
        return route.abort();
      }
      return route.continue();
    });
    await page.route("https://cdn.plaid.com/**", route => route.fulfill({ contentType: "text/javascript", body: "" }));
    const root = "/real-estate/e2e-cedar-park-duplex";
    await page.goto(root + "/monthly-review?reviewMonth=2026-06");
    await page.getByRole("link", { name: "Property settings", exact: true }).click();
    const nav = page.getByRole("navigation", { name: "Property settings" });
    await expect(nav).toBeVisible();
    for (const [slug,title] of [["information","Property information"],["edit","Edit property"],["bank","Bank connections"],["valuation","Property valuation"],["photo","Cover photo"]]) {
      await nav.getByRole("link", { name:title, exact:true }).click();
      await expect(page).toHaveURL(new RegExp("/settings/" + slug + "\\?"));
      await expect(page.getByRole("heading", { name:title, exact:true })).toBeVisible();
      await expectNoHorizontalOverflow(page);
      if (slug === "information") {
        const location = page.getByRole("region", { name: "Property location" });
        await expect(location.getByRole("link", { name: "Open in Google Maps" })).toHaveAttribute("href", /Cypress%20Creek/);
        await location.getByRole("button", { name: "Location settings" }).click();
        const dialog = page.getByRole("dialog", { name: "Location settings" });
        await expect(dialog.getByLabel("Latitude")).toBeVisible();
        await expect(dialog.getByLabel("Longitude")).toBeVisible();
        await expect(dialog.getByLabel("Map zoom")).toBeVisible();
        await expect(dialog.getByRole("button", { name: "Save Location" })).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(dialog).not.toBeVisible();
      }
      if (slug === "edit") {
        const status = page.getByRole("button", {name:"Rental status, Rented"});
        await status.click();
        const choices = page.getByRole("dialog", {name:"Rental status"});
        await expect(choices.getByRole("button", {name:"Rented"})).toBeFocused();
        await page.keyboard.press("ArrowDown");
        await expect(choices.getByRole("button", {name:"Vacant"})).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(status).toBeFocused();
        const date = page.getByRole("button", {name:/^Purchase date,/});
        await date.click();
        const calendar = page.getByRole("dialog", {name:"Purchase date",exact:true});
        await calendar.getByRole("button", {name:/^Calendar month,/}).click();
        const months = page.getByRole("dialog", {name:"Choose calendar month"});
        await months.getByRole("button", {name:"Previous year"}).click();
        await months.getByRole("button", {name:"March 2024"}).click();
        await expect(calendar.getByRole("button", {name:"Mar 1, 2024",exact:true})).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(date).toBeFocused();
      }
      if (slug === "bank") await expect(page.getByRole("button", {name:"Check & Sync"})).toBeEnabled();
      if (slug === "valuation") {
        await expect(page.getByText("$565,000",{exact:true})).toBeVisible();
        await expect(page.getByRole("button", { name: "Sync Valuation" })).toBeDisabled();
      }
      if (slug === "photo") {
        await page.reload();
        await expect(page.getByRole("button", {name:"Replace cover photo"})).toBeVisible();
      }
      if (isMobile) await page.getByRole("link", {name:"Settings",exact:true}).click();
    }
    await page.getByRole("link", {name:"Cedar Park Duplex",exact:true}).click();
    await expect(page).toHaveURL(/monthly-review\?reviewMonth=2026-06/);
    expect(writes).toEqual([]);
  });

  test("transaction rules filters, dialogs and keyboard actions", async ({ page, isMobile }) => {
    const writes: string[] = [];
    page.on("request", req => { if (req.method() === "POST") writes.push(req.url()); });
    await page.goto("/real-estate/rules");
    const city = page.getByRole("button", { name: /City utilities/i });
    const repairs = page.getByRole("button", { name: /Property repairs/i });
    await expect(city).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByText("$142.18", {exact: true})).toBeVisible();
    await repairs.click();
    await expect(city).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("button", {name:"Reactivate"})).toBeVisible();
    await page.getByRole("button", {name:"Inactive",exact:true}).click();
    await expect(city).toHaveCount(0);
    await page.getByRole("button", {name:"Edit rule"}).click();
    const edit = page.getByRole("dialog", {name:"Edit rule",exact:true});
    await expect(edit.getByLabel("Rule name")).toHaveValue("Property repairs");
    await edit.getByRole("button", {name:/Assigned property,/}).click();
    await page.keyboard.press("Home");
    await page.keyboard.press("Enter");
    await expect(edit.getByRole("button", {name:"Assigned property, Cedar Park Duplex"})).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(edit).toHaveCount(0);
    await expect(page.getByRole("button", {name:"Edit rule"})).toBeFocused();
    await page.getByRole("button", {name:"Delete rule",exact:true}).click();
    const confirmation = page.getByRole("dialog", {name:"Delete rule?"});
    await expect(confirmation.getByRole("button", {name:"Cancel"})).toBeFocused();
    await confirmation.getByRole("button", {name:"Cancel"}).click();
    await page.getByRole("button", {name:"New rule"}).click();
    if (isMobile) {
      await expect(page.getByRole("button", { name: "Close dialog", exact: true })).toBeFocused();
      await expect(page.getByLabel("Rule name")).toHaveCSS("font-size", "16px");
    } else {
      await expect(page.getByLabel("Rule name")).toBeFocused();
    }
    await expect(page.getByRole("button", {name:"Create rule"})).toBeVisible();
    await page.keyboard.press("Escape");
    await expectNoHorizontalOverflow(page);
    expect(writes).toEqual([]);
  });
});
