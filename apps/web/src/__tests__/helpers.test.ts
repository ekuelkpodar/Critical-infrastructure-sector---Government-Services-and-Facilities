import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { formatCompact, formatPeriod, formatValue, suppressionLabel } from "../../../../packages/ui/src/format";
import { classBreaks, classIndex } from "../../../../packages/visualizations/src/ChoroplethMap";
import { inkOn } from "../../../../packages/visualizations/src/options";
import { toCsv } from "../../../../packages/visualizations/src/theme";
import { ADMIN_VIEWS, NAV, SECTOR_BASE, findModule, localPath } from "../lib/nav";
import { QUESTIONS, briefPath, parseKey, readBrief } from "../lib/briefs";
import { paramsFromQuery, paramsToQuery, summaryRows } from "../lib/labs";

describe("formatValue", () => {
  it("renders missing values as a dash, never as zero", () => {
    expect(formatValue(null)).toBe("—");
    expect(formatValue(undefined, "USD")).toBe("—");
    expect(formatValue(0)).toBe("0");
  });
  it("formats currency, percentages and large counts", () => {
    expect(formatValue(901_000_000_000, "USD")).toBe("$901 billion");
    expect(formatValue(10.2, "percent")).toBe("10.2%");
    expect(formatValue(10.2, "percent", { signed: true })).toBe("+10.2%");
    expect(formatValue(-1.7, "percent", { signed: true })).toBe("-1.7%");
    expect(formatValue(14961, "establishments")).toBe("14,961");
    expect(formatCompact(423_600_000)).toBe("423.6 million");
  });
  it("keeps each observation's own reporting period readable", () => {
    expect(formatPeriod("2026-10")).toBe("Oct 2026");
    expect(formatPeriod("2017/2022", "interval")).toBe("2017 to 2022");
    expect(formatPeriod("2023")).toBe("2023");
  });
  it("explains why a value is missing", () => {
    expect(suppressionLabel("suppressed_by_source")).toMatch(/source/i);
    expect(suppressionLabel("suppressed_by_platform")).toMatch(/small cell/i);
    expect(suppressionLabel("none")).toBe("");
  });
});

describe("choropleth classes", () => {
  it("builds increasing quantile breaks and ignores non-finite values", () => {
    const b = classBreaks([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, NaN, Infinity], false);
    expect(b.length).toBeGreaterThan(0);
    expect([...b].sort((x, y) => x - y)).toEqual(b);
    expect(new Set(b).size).toBe(b.length);
    expect(classIndex(1, b)).toBe(0);
    expect(classIndex(10, b)).toBe(b.length);
  });
  it("collapses duplicate breaks when most values are equal", () => {
    expect(classBreaks([0, 0, 0, 0, 0, 0, 0, 5], false).length).toBeLessThanOrEqual(1);
    expect(classBreaks([], false)).toEqual([]);
  });
  it("uses breaks symmetric around zero for change maps", () => {
    const b = classBreaks([-30, -12, -4, -1, 0, 2, 5, 9, 14, 40], true);
    expect(b).toHaveLength(4);
    expect(b[0]).toBe(-b[3]);
    expect(b[1]).toBe(-b[2]);
    expect(classIndex(0, b)).toBe(2);
  });
});

describe("chart helpers", () => {
  it("chooses readable ink for light and dark fills", () => {
    expect(inkOn("#f2a600")).toBe("#0b1a30");
    expect(inkOn("#0e3d7e")).toBe("#ffffff");
  });
  it("escapes CSV cells and leaves missing values empty", () => {
    expect(toCsv(["a", "b"], [["x,y", null], ['say "hi"', 0]])).toBe('a,b\n"x,y",\n"say ""hi""",0');
  });
});

describe("CSV safety", () => {
  it("neutralizes cells that a spreadsheet would run as a formula", () => {
    const out = toCsv(["a"], [["=1+1"], ["@x"], ["+cmd"], ["-cmd"], [-5]]).split("\n").slice(1);
    for (const line of out.slice(0, 4)) expect(line.replace(/^"/, "")).toMatch(/^'/);
    expect(out[4]).toBe("-5");
  });
});

describe("navigation", () => {
  const modules = NAV.flatMap((g) => g.modules);
  it("has nine groups and fifty-four modules with unique routes", () => {
    expect(NAV).toHaveLength(9);
    expect(modules).toHaveLength(54);
    expect(new Set(modules.map((m) => m.href)).size).toBe(54);
    expect(ADMIN_VIEWS).toHaveLength(5);
  });
  it("links only to routes that exist (no dead navigation)", () => {
    const app = fileURLToPath(new URL("../app", import.meta.url));
    const topics = readFileSync(fileURLToPath(new URL("../../../../data/seeds/government-services-and-facilities/content/topics.yaml", import.meta.url)), "utf8");
    for (const m of modules) expect(existsSync(`${app}${m.href}/page.tsx`) || topics.includes(`slug: ${m.href.slice(1)}\n`), m.href).toBe(true);
  });
  it("resolves detail pages and sector-prefixed addresses", () => {
    expect(findModule("/controls/access-review")?.module.href).toBe("/controls");
    expect(localPath(`${SECTOR_BASE}/atlas`)).toBe("/atlas");
    expect(localPath(SECTOR_BASE)).toBe("/");
    expect(findModule("/nope")).toBeNull();
  });
});

describe("shared briefs", () => {
  it("reads only known question ids, places and figure numbers", () => {
    const b = readBrief({ question: "<script>", place: "../US", figures: "9,x,2,2" });
    expect(b.question.id).toBe(QUESTIONS[0].id);
    expect(b.place).toBe("US");
    expect(b.figures).toEqual([2]);
  });
  it("round-trips a link and holds only well-formed metric keys", () => {
    const q = QUESTIONS[1]; const u = new URL(briefPath(q.id, "OH", [1, 3], q.metrics.length), "http://x");
    expect(readBrief(Object.fromEntries(u.searchParams))).toEqual({ question: q, place: "OH", figures: [1, 3] });
    for (const m of QUESTIONS.flatMap((x) => x.metrics)) expect(parseKey(m), m).not.toBeNull();
    expect(parseKey("a~b~2024;drop")).toBeNull();
  });
});

describe("lab links", () => {
  const model = { parameters: [{ name: "days", title: "Days", type: "integer", default: 4, min: 1, max: 10, step: 1, lever: true }] } as any;
  it("drops values that are unknown, out of range or not whole numbers", () => {
    for (const bad of ["0", "11", "2.5", "abc", ""]) expect(paramsFromQuery(model, () => bad).days).toBe(4);
    expect(paramsFromQuery(model, (k) => (k === "b_days" ? "3" : null), "b_").days).toBe(3);
    expect(paramsToQuery(model, { days: 3 }, "b_")).toEqual([["b_days", "3"]]);
  });
  it("shows a result that never happens as never, not zero", () => {
    expect(summaryRows({ recovery_day: null, finished: 5 })).toEqual([["Recovery day", "Never"], ["Finished", "5"]]);
  });
});
