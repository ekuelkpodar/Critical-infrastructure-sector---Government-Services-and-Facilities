// Takes the documentation tour from a running stack: `node scripts/screenshots.mjs [http://localhost:3000]`.
// Pages are captured as they are. Nothing is mocked or edited.
import { createRequire } from "node:module";
const { chromium } = createRequire(new URL("../package.json", import.meta.url))("@playwright/test");
const base = process.argv[2] ?? "http://localhost:3000";
const browser = await chromium.launch({ executablePath: process.env.ATLAS_CHROMIUM || undefined });
const shots = [
  ["01-overview", "/"],
  ["02-follow-a-request", "/follow-a-request?step=8"],
  ["03-follow-a-dollar", "/follow-a-dollar"],
  ["04-map", "/atlas?state=39"],
  ["05-service-profile", "/service-catalog/public-records-request"],
  ["06-knowledge-graph", "/knowledge-graph"],
  ["07-comparison", "/comparison"],
  ["08-controls", "/controls"],
  ["09-assessment-demo", "/assessment", async (p) => { await p.locator("button[aria-pressed]").filter({ hasText: /./ }).nth(1).click(); await p.waitForTimeout(800); }],
  ["10-lab", "/simulation-lab/service-backlog"],
  ["11-academy", "/academy"],
  ["12-evidence-drawer", "/comparison", async (p) => { await p.getByRole("button", { name: "Definition and source" }).first().click(); await p.waitForTimeout(500); }],
  ["13-dark", "/follow-a-request?step=8", null, { colorScheme: "dark" }],
  ["14-mobile", "/follow-a-request?step=8", null, { viewport: { width: 390, height: 844 } }],
  ["15-mobile-map", "/atlas", null, { viewport: { width: 390, height: 844 } }],
];
await Promise.all([0, 1, 2].map(async (w) => {
  for (const [name, path, act, opts] of shots.filter((_, i) => i % 3 === w)) {
    const c = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2, colorScheme: "light", ...opts });
    const p = await c.newPage();
    await p.goto(base + path, { waitUntil: "networkidle" }); await p.waitForTimeout(1200);
    if (act) await act(p);
    await p.screenshot({ path: new URL(`../docs/screenshots/${name}.jpg`, import.meta.url).pathname, type: "jpeg", quality: 82 });
    await c.close();
  }
}));
await browser.close();
