import { type Page, expect } from "@playwright/test";
import { NAV } from "../../apps/web/src/lib/nav";

export const DETAILS = [
  "/service-catalog/public-records-request", "/archetypes/branch-library", "/controls/data-inventory-classification", "/regulations/nsm-22",
  "/simulation-lab/records-processing", "/academy/levels-of-government", "/reports/brief?question=public-workforce&place=39",
  "/search?q=library", "/account", "/admin/review",
];
export const ROUTES = [...new Set(["/", ...NAV.flatMap((g) => g.modules.map((m) => m.href)), ...DETAILS])];
export const PASSWORD = "test-only-password-123";

/** Collects script errors, failed requests and console errors of a page. */
export function watch(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`script: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text()}`); });
  page.on("response", (r) => { if (r.status() >= 400 && !r.url().endsWith("/api/v1/auth/me")) errors.push(`${r.status()} ${r.url()}`); });
  return errors;
}

export async function settled(page: Page) {
  await expect(page.locator("h1").first()).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
}

export const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

export async function signUp(page: Page, email: string, purpose: "Learn and share" | "Save private assessments" = "Save private assessments") {
  await page.goto("/account");
  await page.getByRole("tab", { name: "Create account" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("radio", { name: purpose }).check();
  await page.locator("form").getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Signed in" })).toBeVisible();
}
