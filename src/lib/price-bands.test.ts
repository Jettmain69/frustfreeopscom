import { describe, expect, it } from "vitest";
import { PRICE_BANDS, filterTasks, openPriceBand, priceBandByKey, priceBandLabel, priceInBand, type TaskFilterValues } from "./tasks";
import { canUseQuotations, featuredForHome, parseQuoteAmount, quoteIsFeaturedFor, quoteRequestSchema, unreadQuoteResponseCount, type QuoteRequest } from "./quotes";

const base: TaskFilterValues = { category: "all", minPrice: "", maxPrice: "" };
const task = (price: number, deadline: string | null = null) => ({ category: "Design", price, deadline });

describe("price bands", () => {
  it("offers the seven ranges without tier names", () => {
    expect(PRICE_BANDS.map(b => b.range)).toEqual(["$5 – $200", "$200 – $399", "$400 – $800", "$800 – $1,200", "$1,200 – $5,000", "$5,000 – $10,000", "$10,000+"]);
    for (const band of PRICE_BANDS) expect(priceBandLabel(band)).not.toMatch(/Normal|Advanced|Elite/);
  });
  it("opens every price range, including $10,000+", () => {
    expect(PRICE_BANDS.every(b => !b.soon)).toBe(true);
    for (const band of PRICE_BANDS) expect(openPriceBand(band.key)).toEqual(band);
    for (const key of ["nope", ""]) expect(openPriceBand(key)).toBeUndefined();
    expect(quoteRequestSchema.innerType().shape.budget_band.safeParse("400-800").success).toBe(true);
    expect(quoteRequestSchema.innerType().shape.budget_band.safeParse("5-200").success).toBe(true);
  });
  it("puts every price in exactly one band", () => {
    for (const price of [5, 200, 200.5, 201, 399, 399.5, 400, 800, 800.01, 1200, 1200.01, 5000, 5000.01, 10000, 10000.01, 250000])
      expect(PRICE_BANDS.filter(b => priceInBand(price, b))).toHaveLength(1);
    expect(priceInBand(399.5, priceBandByKey("201-399")!)).toBe(true);
    expect(priceInBand(400, priceBandByKey("400-800")!)).toBe(true);
  });
  it("filters tasks by any price band and ignores unknown ones", () => {
    const tasks = [task(50), task(250), task(450), task(3000)];
    expect(filterTasks(tasks, { ...base, priceBand: "201-399" }).map(t => t.price)).toEqual([250]);
    expect(filterTasks(tasks, { ...base, priceBand: "5-200" }).map(t => t.price)).toEqual([50]);
    expect(filterTasks(tasks, { ...base, priceBand: "1200-5000" }).map(t => t.price)).toEqual([3000]);
    expect(filterTasks(tasks, { ...base, priceBand: "nope" })).toHaveLength(4);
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
    expect(quoteRequestSchema.safeParse({ ...brief, goals: "", deliverables: "" }).success).toBe(true);
  });
  it("allows quotation requests without a category or removed fields", () => {
    expect(quoteRequestSchema.safeParse({ ...brief, category: "", goals: "", deliverables: "", budget_band: "", tags: [] }).success).toBe(true);
    expect(quoteRequestSchema.safeParse({ ...brief, category: "invalid" }).success).toBe(false);
  });
  it("accepts only https reference links, known budget ranges and ordered dates", () => {
    expect(quoteRequestSchema.safeParse({ ...brief, reference_url: "http://example.com" }).success).toBe(false);
    expect(quoteRequestSchema.safeParse({ ...brief, reference_url: "https://example.com/brief" }).success).toBe(true);
    expect(quoteRequestSchema.safeParse({ ...brief, budget_band: "1-2" }).success).toBe(false);
    expect(quoteRequestSchema.safeParse({ ...brief, budget_band: "5-200" }).success).toBe(true);
    expect(quoteRequestSchema.safeParse({ ...brief, start_date: "2999-02-01", target_date: "2999-01-01" }).success).toBe(false);
    expect(quoteRequestSchema.safeParse({ ...brief, target_date: "2000-01-01" }).success).toBe(false);
  });
  it("tags only Pro clients' requests Featured", () => {
    expect(canUseQuotations("pro", "client")).toBe(true);
    for (const plan of ["free", null, undefined, ""]) expect(canUseQuotations(plan, "client")).toBe(false);
    expect(quoteIsFeaturedFor("pro")).toBe(true);
    expect(quoteIsFeaturedFor("free")).toBe(false);
    expect(quoteIsFeaturedFor(null)).toBe(false);
  });
  it("opens quotations to every worker without granting Client Pro", () => {
    for (const plan of ["free", "pro", null, undefined, ""]) expect(canUseQuotations(plan, "worker")).toBe(true);
    expect(canUseQuotations("free", "client")).toBe(false);
    expect(canUseQuotations("pro", null)).toBe(false);
  });
  it("counts only unread worker responses for the Quotations menu", () => {
    expect(unreadQuoteResponseCount([
      { kind: "quote_response", read_at: null },
      { kind: "quote_response", read_at: "2026-12-20T12:00:00Z" },
      { kind: "quote_response", read_at: null },
      { kind: "quote_reply", read_at: null },
      { kind: "quote_accepted", read_at: null },
    ])).toBe(2);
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
