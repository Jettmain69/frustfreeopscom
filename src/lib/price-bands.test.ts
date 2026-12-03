import { describe, expect, it } from "vitest";
import { PRICE_BANDS, canUsePriceBands, planFilters, filterTasks, priceBandByKey, priceInBand, type TaskFilterValues } from "./tasks";
import { canUseQuotations, featuredForHome, parseQuoteAmount, quoteIsFeaturedFor, quoteRequestSchema, type QuoteRequest } from "./quotes";

const base: TaskFilterValues = { category: "all", minPrice: "", maxPrice: "" };
const task = (price: number, deadline: string | null = null) => ({ category: "Design", price, deadline });

describe("price bands", () => {
  it("offers the six ranges with their names", () => {
    expect(PRICE_BANDS.map(b => [b.range, b.tier])).toEqual([
      ["$5 – $200", "Normal"], ["$201 – $800", "Normal"], ["$800 – $1,200", "Normal"],
      ["$1,200 – $5,000", "Advanced"],
      ["$5,000 – $10,000", "Elite Projects — Teams Onboarding"], ["$10,000+", "Elite Projects — Teams Onboarding"],
    ]);
  });
  it("puts every price in exactly one band", () => {
    for (const price of [5, 200, 200.5, 201, 800, 800.01, 1200, 1200.01, 5000, 5000.01, 10000, 10000.01, 250000])
      expect(PRICE_BANDS.filter(b => priceInBand(price, b))).toHaveLength(1);
    expect(priceInBand(800, priceBandByKey("201-800")!)).toBe(true);
    expect(priceInBand(10000.01, priceBandByKey("10000-plus")!)).toBe(true);
  });
  it("filters tasks by the chosen band and ignores an unknown one", () => {
    const tasks = [task(50), task(450), task(1000), task(3000), task(7000), task(20000)];
    expect(filterTasks(tasks, { ...base, priceBand: "1200-5000" }).map(t => t.price)).toEqual([3000]);
    expect(filterTasks(tasks, { ...base, priceBand: "10000-plus" }).map(t => t.price)).toEqual([20000]);
    expect(filterTasks(tasks, { ...base, priceBand: "nope" })).toHaveLength(6);
  });
});

describe("price range is Pro only", () => {
  it("is open to Pro members and locked for everyone else", () => {
    expect(canUsePriceBands("pro")).toBe(true);
    for (const plan of ["free", null, undefined, ""]) expect(canUsePriceBands(plan)).toBe(false);
  });
  it("ignores a chosen range for a Free member and keeps the other filters", () => {
    const tasks = [task(50), task(3000)];
    const chosen = { ...base, category: "Design" as const, priceBand: "1200-5000" };
    expect(filterTasks(tasks, planFilters(chosen, "free")).map(t => t.price)).toEqual([50, 3000]);
    expect(planFilters(chosen, "free").category).toBe("Design");
    expect(filterTasks(tasks, planFilters(chosen, "pro")).map(t => t.price)).toEqual([3000]);
  });
});

describe("deadline date range", () => {
  const tasks = [task(10, "2026-12-05T09:00:00"), task(20, "2026-12-10T23:30:00"), task(30, "2026-12-20T12:00:00"), task(40, null)];
  it("keeps deadlines from the first to the last picked day, both included", () => {
    expect(filterTasks(tasks, { ...base, dueFrom: "2026-12-05", dueTo: "2026-12-10" }).map(t => t.price)).toEqual([10, 20]);
  });
  it("works with only a start or only an end, and leaves out tasks without a deadline", () => {
    expect(filterTasks(tasks, { ...base, dueFrom: "2026-12-10" }).map(t => t.price)).toEqual([20, 30]);
    expect(filterTasks(tasks, { ...base, dueTo: "2026-12-09" }).map(t => t.price)).toEqual([10]);
  });
  it("shows everything when no range is picked", () => expect(filterTasks(tasks, base)).toHaveLength(4));
});

describe("quotation requests", () => {
  const brief = { title: "Rebuild our onboarding", category: "Design", brief: "x".repeat(100), goals: "Cut drop-off during signup.", deliverables: "Figma screens and a clickable prototype.", requirements: "", budget_band: "", start_date: "", target_date: "", reference_url: "", tags: [] };
  it("needs a detailed brief", () => {
    expect(quoteRequestSchema.safeParse(brief).success).toBe(true);
    expect(quoteRequestSchema.safeParse({ ...brief, brief: "x".repeat(99) }).success).toBe(false);
    expect(quoteRequestSchema.safeParse({ ...brief, goals: "short" }).success).toBe(false);
  });
  it("accepts only https reference links, known budget ranges and ordered dates", () => {
    expect(quoteRequestSchema.safeParse({ ...brief, reference_url: "http://example.com" }).success).toBe(false);
    expect(quoteRequestSchema.safeParse({ ...brief, reference_url: "https://example.com/brief" }).success).toBe(true);
    expect(quoteRequestSchema.safeParse({ ...brief, budget_band: "1-2" }).success).toBe(false);
    expect(quoteRequestSchema.safeParse({ ...brief, budget_band: "1200-5000" }).success).toBe(true);
    expect(quoteRequestSchema.safeParse({ ...brief, start_date: "2999-02-01", target_date: "2999-01-01" }).success).toBe(false);
    expect(quoteRequestSchema.safeParse({ ...brief, target_date: "2000-01-01" }).success).toBe(false);
  });
  it("tags only Pro clients' requests Featured", () => {
    expect(canUseQuotations("pro")).toBe(true);
    for (const plan of ["free", null, undefined, ""]) expect(canUseQuotations(plan)).toBe(false);
    expect(quoteIsFeaturedFor("pro")).toBe(true);
    expect(quoteIsFeaturedFor("free")).toBe(false);
    expect(quoteIsFeaturedFor(null)).toBe(false);
  });
  it("highlights only open Featured requests on Home", () => {
    const r = (featured: boolean, status: "open" | "closed") => ({ featured, status } as QuoteRequest);
    expect(featuredForHome([r(true, "open"), r(false, "open"), r(true, "closed")])).toHaveLength(1);
  });
  it("checks a worker's quoted amount", () => {
    expect(parseQuoteAmount("")).toEqual({ ok: true, amount: null });
    expect(parseQuoteAmount("1500.50")).toEqual({ ok: true, amount: 1500.5 });
    expect(parseQuoteAmount("0")).toEqual({ ok: false });
    expect(parseQuoteAmount("12.345")).toEqual({ ok: false });
  });
});
