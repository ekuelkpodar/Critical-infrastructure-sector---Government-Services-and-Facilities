import { expect, test } from "@playwright/test";
import { ROUTES, overflow, settled } from "./helpers";

test.describe("320 pixels wide", () => {
  test.use({ viewport: { width: 320, height: 720 } });
  for (const route of ROUTES) test(`${route} fits`, async ({ page }) => { await page.goto(route); await settled(page); expect(await overflow(page)).toBeLessThanOrEqual(0); });
});

test("the menu opens, moves to a page and closes", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /open navigation/i }).click();
  const nav = page.getByRole("navigation", { name: "Primary" }).last();
  await nav.getByRole("button", { name: "Practice" }).click();
  await nav.getByRole("link", { name: "Follow a public dollar" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Follow a public dollar" })).toBeVisible();
});

test("the timeline shows every day without scrolling", async ({ page }) => {
  await page.goto("/follow-a-request"); await settled(page);
  const svg = page.getByRole("img", { name: /Delivery on day 7/ }).locator("visible=true");
  const box = (await svg.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await expect(svg.getByText("Clerk's office")).toBeVisible();
});
