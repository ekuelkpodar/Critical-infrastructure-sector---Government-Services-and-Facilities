import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { DETAILS, ROUTES, settled, watch } from "./helpers";

for (const route of ROUTES) {
  test(`route ${route} renders, explains itself and passes axe`, async ({ page }) => {
    const errors = watch(page);
    const r = await page.goto(route);
    expect(r?.status()).toBe(200);
    await settled(page);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.getByText("Local preview, pending editorial review.").first()).toBeVisible();
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 160)}`)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("dark mode passes contrast checks on representative pages", async ({ browser }) => {
  const context = await browser.newContext({ colorScheme: "dark" });
  for (const route of ["/", "/atlas", "/follow-a-dollar", "/workforce", "/assessment", ...DETAILS.slice(0, 3)]) {
    const page = await context.newPage();
    await page.goto(route); await settled(page);
    const axe = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze();
    expect(axe.violations.flatMap((v) => v.nodes.map((n) => `${route} ${n.html.slice(0, 160)}`))).toEqual([]);
    await page.close();
  }
  await context.close();
});

test("the canonical sector entry serves the same pages and old names redirect to it", async ({ page, request }) => {
  await page.goto("/sectors/government-services-and-facilities/atlas"); await settled(page);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/sectors\/government-services-and-facilities\/atlas$/);
  await expect(page.getByRole("link", { name: "Geographic atlas" }).first()).toHaveAttribute("aria-current", "page");
  const old = await request.get("/sectors/government-facilities/atlas", { maxRedirects: 0 });
  expect(old.status()).toBe(308);
  expect(old.headers().location).toContain("/sectors/government-services-and-facilities/atlas");
});

test("unknown pages and records return 404", async ({ page }) => {
  for (const p of ["/no-such-page", "/service-catalog/no-such-service", "/admin/no-such-view", "/chemicals"]) expect((await page.goto(p))?.status(), p).toBe(404);
});

test("internal links and anchors lead somewhere", async ({ page, request }) => {
  const seen = new Map<string, string>();
  for (const route of ROUTES) {
    const html = await (await request.get(route)).text();
    for (const m of html.matchAll(/href="(\/[^"#?]*)/g)) if (!m[1].startsWith("/_next")) seen.set(m[1], route);
  }
  const bad: string[] = [];
  const todo = [...seen];
  await Promise.all(Array.from({ length: 6 }, async () => { for (let x = todo.pop(); x; x = todo.pop()) { const r = await request.get(x[0]); if (r.status() >= 400) bad.push(`${r.status()} ${x[0]} on ${x[1]}`); } }));
  expect(bad).toEqual([]);
  expect(seen.size).toBeGreaterThan(100);
  await page.goto("/");
  await page.getByRole("link", { name: "Disclosure policy" }).click();
  await expect(page).toHaveURL(/\/methodology#disclosure$/);
  await expect(page.locator("#disclosure")).toBeVisible();
});
