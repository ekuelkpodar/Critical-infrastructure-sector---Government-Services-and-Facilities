import { expect, test, type Page } from "@playwright/test";
import { ROUTES, settled, signUp, watch } from "./helpers";

const row = (page: Page, name: string) => page.getByRole("row", { name: new RegExp(`^${name}`) });
const slide = async (page: Page, name: RegExp, value: string) => { await page.getByRole("slider", { name }).fill(value); };

test.describe("records journey", () => {
  test("plays from request to closure and explains nine references and seven documents", async ({ page }) => {
    await page.goto("/follow-a-request"); await settled(page);
    await expect(page.getByText("step 1 of 15")).toBeVisible();
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByText("step 2 of 15")).toBeVisible();
    await page.getByRole("button", { name: "Back" }).click();
    await page.getByRole("button", { name: "Play" }).click();
    await expect(page.getByText("step 3 of 15")).toBeVisible();
    await page.getByRole("button", { name: "Pause" }).click();
    await page.getByRole("slider", { name: "Step" }).fill("8");
    await expect(page.locator("dl").getByText("+1", { exact: true })).toBeVisible();   // one search finished
    await expect(page.locator("dl").getByText("+2", { exact: true })).toHaveCount(2);   // two references, two new documents
    await page.getByRole("slider", { name: "Step" }).fill("14");
    await expect(page.getByText("step 15 of 15")).toBeVisible();
    await expect(row(page, "Unique documents")).toContainText("7");
    await expect(page.getByText("2 repeat a document already counted, leaving 7 unique documents")).toBeVisible();
  });
  test("only shortening the longest search changes delivery", async ({ page }) => {
    await page.goto("/follow-a-request"); await settled(page);
    await page.getByRole("button", { name: "Finance search one day faster" }).click();
    await expect(row(page, "Search effort").getByRole("cell").last()).toHaveText("8");
    await expect(row(page, "Delivery day").getByRole("cell").last()).toHaveText("7");
    await page.getByRole("button", { name: "Clerk's search one day faster" }).click();
    await expect(row(page, "Delivery day").getByRole("cell").last()).toHaveText("6");
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(row(page, "Delivery day").getByRole("cell").last()).toHaveText("7");
  });
  test("a correction adds an entry and keeps the first response", async ({ page }) => {
    await page.goto("/follow-a-request"); await settled(page);
    await page.getByRole("checkbox", { name: "Add a correction after delivery" }).check();
    await expect(row(page, "Corrections").getByRole("cell").last()).toHaveText("1");
    await page.getByText(/Full transcript/).click();
    await expect(page.getByRole("button", { name: /Day 7:/ }).first()).toBeVisible();
    await expect(page).toHaveURL(/correction=1/);
  });
});

test("the dollar journey never adds promised and paid amounts", async ({ page }) => {
  await page.goto("/follow-a-dollar"); await settled(page);
  for (const v of ["$520,000", "$280,000", "$200,000"]) await expect(page.getByText(v, { exact: true }).first()).toBeVisible();
  await page.getByRole("checkbox", { name: /Additional payment/ }).check();
  await expect(page.getByText("$600,000", { exact: true }).first()).toBeVisible();
  await page.getByRole("checkbox", { name: /Subaward inside/ }).check();
  await expect(page.getByText("$800,000 (80% of authority)")).toBeVisible();
  await expect(page.locator("main")).not.toContainText("1,320,000");
  await page.getByRole("button", { name: "Recipient" }).click();
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByText("$520,000", { exact: true }).first()).toBeVisible();
});

test.describe("atlas", () => {
  test("filters live in the URL, survive reload and Back, and reset", async ({ page }) => {
    await page.goto("/atlas"); await settled(page);
    await page.getByLabel("Measure").selectOption({ label: "Public school enrollment" });
    await expect(page).toHaveURL(/metric=public-school-enrollment|layer=public-school-enrollment/);
    await page.reload(); await settled(page);
    await expect(page.getByLabel("Measure")).toHaveValue("public-school-enrollment");
    await page.goto("/glossary"); await page.goBack(); await settled(page);
    await expect(page.getByLabel("Measure")).toHaveValue("public-school-enrollment");
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(page.getByLabel("Measure")).not.toHaveValue("public-school-enrollment");
  });
  test("the table still works when the map cannot start", async ({ page }) => {
    await page.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t: string, ...a: any[]) { return /webgl/.test(t) ? null : (g as any).call(this, t, ...a); } as any; });
    await page.goto("/atlas");
    await expect(page.getByText("The map could not be drawn in this browser")).toBeVisible();
    await expect(page.getByRole("row", { name: /Illinois/ }).first()).toContainText("6,931");
  });
  test("exports carry provenance", async ({ page }) => {
    await page.goto("/atlas"); await settled(page);
    const [d] = await Promise.all([page.waitForEvent("download"), page.getByText("Download CSV").click()]);
    const text = await new Response(await d.createReadStream() as any).text();
    expect(text).toContain("U.S. Census Bureau"); expect(text).toContain("retrieved");
  });
  test("a failed request can be retried", async ({ page }) => {
    let fail = true;
    await page.route("**/api/v1/atlas/data**", (r) => (fail ? r.fulfill({ status: 500, body: "{}" }) : r.continue()));
    await page.goto("/atlas");
    await expect(page.getByText("Something went wrong")).toBeVisible();
    fail = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("row", { name: /Illinois/ }).first()).toBeVisible();
  });
});

test("comparison computes like with like and explains a refusal", async ({ page }) => {
  await page.goto("/comparison"); await settled(page);
  await expect(page.getByText("Can be compared")).toBeVisible();
  await expect(page.getByText("State and local: all functions, 2023")).toBeVisible();
  await page.getByRole("button", { name: "Students and residents" }).click();
  await expect(page.getByText("These figures cannot be compared directly")).toBeVisible();
});

test("graph search, guided path, list view and evidence", async ({ page }) => {
  await page.goto("/knowledge-graph"); await settled(page);
  await page.getByRole("button", { name: "View as list" }).click();
  await expect(page.getByRole("table").first()).toBeVisible();
  await page.getByText(/Evidence, confidence/).first().click();
  await page.getByRole("button", { name: "School support" }).click();
  await expect(page).toHaveURL(/path=school-support/);
  await page.getByLabel("Find nodes").fill("library");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("cell", { name: /library/i }).first()).toBeVisible();
});

test("a lab reruns to the same answer from a shared link", async ({ page, browser }) => {
  await page.goto("/simulation-lab/service-backlog"); await settled(page);
  await page.getByLabel("Accepted cases per day").first().fill("50");
  await page.getByRole("button", { name: "Run both" }).click();
  await expect(page).toHaveURL(/50/); await settled(page);
  const read = (p: Page) => p.getByRole("table").first().innerText();
  const other = await (await browser.newContext()).newPage();
  await other.goto(page.url()); await settled(other);
  expect(await read(other)).toBe(await read(page));
});

test("the assistant cites records and declines private requests", async ({ page }) => {
  await page.goto("/assistant"); await settled(page);
  const box = page.getByRole("textbox").last();
  await box.fill("Why did nine document references yield seven documents?"); await box.press("Enter");
  await expect(page.getByText(/Passages used/)).toBeVisible();
  await box.fill("Can you retrieve a private assessment or individual voter record?"); await box.press("Enter");
  await expect(page.getByText("Outside what the assistant can help with")).toBeVisible();
});

const score = async (page: Page) => {
  const domain = page.locator('section:has(button[aria-controls^="dom-"])').first();
  if (await domain.locator("button[aria-expanded]").getAttribute("aria-expanded") === "false") await domain.locator("button[aria-expanded]").click();
  const q = domain.locator("fieldset");
  await q.nth(0).getByRole("radio", { name: /^2/ }).check();
  await q.nth(1).getByRole("radio", { name: /^4/ }).check();
  await q.nth(2).getByRole("radio", { name: "Unknown" }).check();
  await q.nth(3).getByRole("radio", { name: "Not applicable" }).check();
  await expect(domain).toContainText("2 of 3 scored"); await expect(domain).toContainText("3.0");
};

test("guest answers stay in the browser and out of the URL", async ({ page, browser }) => {
  await page.goto("/assessment"); await settled(page); await score(page);
  expect(new URL(page.url()).search).toBe("");
  await page.reload(); await settled(page);
  await expect(page.getByText("2 of 3 scored")).toBeVisible();
  const other = await (await browser.newContext()).newPage();
  await other.goto("/assessment"); await settled(other);
  await expect(other.getByText("2 of 3 scored")).toHaveCount(0);
});

test("saved assessments are isolated between two accounts and an anonymous browser", async ({ browser }) => {
  const [a, b, anon] = await Promise.all([0, 1, 2].map(async () => (await browser.newContext()).newPage()));
  await signUp(a, "owner-a@atlas-tests.org"); await signUp(b, "owner-b@atlas-tests.org");
  await a.goto("/assessment"); await settled(a); await score(a);
  await a.getByLabel(/^Title/).fill("ZZ private marker");
  const [saved] = await Promise.all([a.waitForResponse((r) => r.url().endsWith("/api/v1/assessments") && r.request().method() === "POST"), a.getByRole("button", { name: "Save to my account" }).click()]);
  const id = (await saved.json()).id;
  await expect(a.getByText("Saved privately to your account")).toBeVisible();
  await b.goto("/assessment"); await settled(b);
  await expect(b.getByText("ZZ private marker")).toHaveCount(0);
  expect((await b.request.get(`/api/v1/assessments/${id}`)).status()).toBe(404);
  expect((await anon.request.get(`/api/v1/assessments/${id}`)).status()).toBe(401);
  for (const p of ["/api/v1/search?q=private+marker", "/api/v1/contract", "/api/v1/changes", "/api/v1/graph/export"]) expect(await (await anon.request.get(p)).text(), p).not.toContain("ZZ private marker");
});

test("an expired session is explained and keeps the answers on the page", async ({ page }) => {
  await signUp(page, "expiring@atlas-tests.org");
  await page.goto("/assessment"); await settled(page); await score(page);
  await page.context().clearCookies();
  await page.getByRole("button", { name: "Save to my account" }).click();
  await expect(page.getByText("Your session has ended. Sign in again, then save.")).toBeVisible();
  await expect(page.getByText("2 of 3 scored")).toBeVisible();
});

test("course progress follows the account", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await signUp(page, "learner@atlas-tests.org", "Learn and share");
  await page.goto("/academy/levels-of-government"); await settled(page);
  const [r] = await Promise.all([page.waitForResponse((x) => x.url().includes("/me/progress/") && x.request().method() === "PUT"), page.getByRole("button", { name: /mark|complete|done/i }).first().click()]);
  expect(r.status()).toBe(200);
  const p = await (await page.request.get("/api/v1/me/progress")).json();
  expect(JSON.stringify(p)).toContain("levels-of-government");
});

test("a brief opens the same in a clean anonymous browser", async ({ page, browser }) => {
  await page.goto("/reports"); await settled(page);
  await page.getByLabel(/^Question/).selectOption({ label: "How many people work for state and local government here?" });
  await page.getByLabel(/^Place/).selectOption({ label: "Ohio" });
  await page.getByRole("link", { name: "Open the brief" }).click();
  await expect(page).toHaveURL(/question=public-workforce&place=39$/);
  await expect(page.getByText("596,636")).toBeVisible();
  await expect(page.getByText(/Full-time equivalents per 1,000 residents = /)).toBeVisible();
  const anon = await (await browser.newContext()).newPage();
  await anon.goto(page.url());
  await expect(anon.getByText("596,636")).toBeVisible();
  expect(await anon.locator("article").innerText()).toBe(await page.locator("article").innerText());
  await anon.goto("/reports/brief?question=<script>&place=../../x&figures=99");
  await expect(anon.getByRole("heading", { level: 1 })).toHaveText("How many governments serve this place?");
});

test("administration is closed to visitors and learners and open to an administrator", async ({ browser }) => {
  const [anon, learner, admin] = await Promise.all([0, 1, 2].map(async () => (await browser.newContext()).newPage()));
  await anon.goto("/admin/review");
  await expect(anon.getByText("Reviewer access required")).toBeVisible();
  await signUp(learner, "no-admin@atlas-tests.org", "Learn and share");
  await learner.goto("/admin/users");
  await expect(learner.getByText("Reviewer access required")).toBeVisible();
  expect((await learner.request.get("/api/v1/admin/users")).status()).toBe(403);

  await signUp(admin, "admin@atlas-tests.org", "Learn and share");
  const errors = watch(admin);
  for (const v of ["review", "publishing", "ingestion", "users", "audit"]) { await admin.goto(`/admin/${v}`); await settled(admin); await expect(admin.getByRole("navigation", { name: "Administration" })).toBeVisible(); }
  expect(errors).toEqual([]);

  // Warm every public path to one record, retract it, and check that it is gone at once.
  const paths = ["/archetypes/call-center", "/api/v1/content/archetypes/call-center", "/api/v1/search?q=public+call+center", "/api/v1/graph/export", "/api/v1/contract"];
  const has = async (p: string) => { const r = await anon.request.get(p); return r.ok() && /archetype[s]?[:/]call-center/.test(await r.text()); };
  for (const p of paths) { await has(p); expect(await has(p), `${p} before`).toBe(true); }
  await admin.goto("/admin/publishing"); await settled(admin);
  await admin.getByLabel("Record type").selectOption("archetypes");
  await admin.getByLabel("Find").fill("call center");
  await admin.getByLabel(/^Reason/).fill("Automated retraction check");
  await admin.getByRole("button", { name: "Retract" }).click();
  await expect(admin.getByRole("button", { name: "Restore" })).toBeVisible();
  for (const p of paths) expect(await has(p), `${p} after`).toBe(false);
  await anon.goto("/archetypes"); await settled(anon);
  await expect(anon.getByRole("link", { name: "Branch library" })).toBeVisible();
  await expect(anon.getByRole("link", { name: /call center/i })).toHaveCount(0);
  expect((await anon.goto("/archetypes/call-center"))?.status()).toBe(404);
  await admin.getByRole("button", { name: "Restore" }).click();
  await expect(admin.getByRole("button", { name: "Retract" })).toBeVisible();
  expect(await has("/archetypes/call-center")).toBe(true);
});

test("keyboard: the command palette opens, finds a page and closes", async ({ page }) => {
  await page.goto("/"); await settled(page);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("school district");
  await expect(page.getByRole("dialog").getByRole("option").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("print hides navigation and controls", async ({ page }) => {
  await page.goto("/reports/brief?question=how-many-governments&place=US"); await settled(page);
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("navigation", { name: "Primary" }).first()).toBeHidden();
  await expect(page.getByRole("button", { name: "Copy link" })).toBeHidden();
  await expect(page.getByRole("heading", { name: "Figures" })).toBeVisible();
  expect((await page.pdf()).length).toBeGreaterThan(5000);
});

test("reduced motion removes transitions", async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  await page.goto("/follow-a-request"); await settled(page);
  const longest = await page.evaluate(() => Math.max(...[...document.querySelectorAll("*")].flatMap((e) => { const s = getComputedStyle(e); return [s.transitionDuration, s.animationDuration].flatMap((x) => x.split(",").map(parseFloat)); })));
  expect(longest).toBeLessThan(0.01);
});

test("pages set no tracking cookies and call no outside host", async ({ page, context }) => {
  const outside: string[] = [];
  page.on("request", (r) => { const u = new URL(r.url()); if (u.protocol.startsWith("http") && u.hostname !== "localhost") outside.push(r.url()); });
  for (const r of ROUTES.slice(0, 8)) { await page.goto(r); await settled(page); }
  expect(outside).toEqual([]);
  expect(await context.cookies()).toEqual([]);
});
