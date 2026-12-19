import { describe, expect, it } from "vitest";
import { DEMO_BUDGET, DEMO_NET, DEMO_SECONDS, DEMO_STEPS, demoScene, demoStepAt } from "./public";
import { intentDestination, parseDraft, parseIntent, INTENT_TTL_MS, PLAIN_INTENT_MS, DRAFT_TTL_MS } from "@/lib/intent";
import { campaignLabel } from "@/lib/funnel";

const now = 1_800_000_000_000, task = "4372369c-6e2d-4cea-b187-1070cd986a98";
describe("registration intent", () => {
  it("keeps the chosen task, country and category for a worker", () => {
    expect(parseIntent({ role: "worker", task, country: "in", category: "Design", at: now }, now)).toEqual({ role: "worker", task, country: "IN", category: "Design", at: now });
  });
  it("drops anything that is not a known, valid value", () => {
    const intent = parseIntent({ role: "worker", task: "https://evil.example/x", country: "India", category: "<script>", dest: "https://evil.example", at: now }, now);
    expect(intent).toEqual({ role: "worker", at: now });
    expect(parseIntent({ role: "admin", at: now }, now)).toBeNull();
    expect(parseIntent("not json", now)).toBeNull();
  });
  it("expires after seven days", () => {
    expect(parseIntent({ role: "client", at: now - INTENT_TTL_MS - 1 }, now)).toBeNull();
    expect(parseIntent({ role: "client", at: now - INTENT_TTL_MS + 1000 }, now)).not.toBeNull();
  });
  it("only ever sends members to fixed internal pages", () => {
    expect(intentDestination(parseIntent({ role: "worker", task, at: now }, now), "worker", now)).toBe(`/connecting?public=${task}`);
    expect(intentDestination(parseIntent({ role: "worker", country: "IN", category: "Design", at: now }, now), "worker", now)).toBe("/connecting?in=IN&category=Design");
    expect(intentDestination(parseIntent({ role: "client", draft: true, at: now }, now), "client", now)).toBe("/dashboard?new=1&draft=explore");
    expect(intentDestination(parseIntent({ role: "client", at: now }, now), "client", now)).toBe("/dashboard?new=1");
  });
  it("returns a member once only, and forgets a plain button click after two hours", () => {
    expect(intentDestination(parseIntent({ role: "worker", task, resumed: true, at: now }, now), "worker", now)).toBeNull();
    expect(intentDestination(parseIntent({ role: "client", at: now - PLAIN_INTENT_MS - 1 }, now), "client", now)).toBeNull();
    expect(intentDestination(parseIntent({ role: "worker", task, at: now - PLAIN_INTENT_MS - 1 }, now), "worker", now)).toBe(`/connecting?public=${task}`);
  });
  it("does nothing when the account's role cannot do what was intended", () => {
    expect(intentDestination(parseIntent({ role: "worker", task, at: now }, now), "client")).toBeNull();
    expect(intentDestination(null, "worker")).toBeNull();
  });
  it("never lets a client carry a task interest or a worker carry a draft", () => {
    expect(parseIntent({ role: "client", task, at: now }, now)).toEqual({ role: "client", at: now });
    expect(parseIntent({ role: "worker", draft: true, at: now }, now)).toEqual({ role: "worker", at: now });
  });
});
describe("temporary task draft", () => {
  it("keeps text fields only and expires after 24 hours", () => {
    expect(parseDraft({ title: " Logo ", description: "A logo", budget: "250", deadline: "2027-01-10", card: "4111", at: now }, now)).toEqual({ title: "Logo", description: "A logo", budget: "250", deadline: "2027-01-10", at: now });
    expect(parseDraft({ title: "Logo", at: now - DRAFT_TTL_MS - 1 }, now)).toBeNull();
  });
  it("drops a budget or deadline that is not a plain amount or date", () => {
    expect(parseDraft({ title: "x", budget: "1e9", deadline: "tomorrow", at: now }, now)).toMatchObject({ budget: "", deadline: "" });
    expect(parseDraft({ at: now }, now)).toBeNull();
  });
});
describe("sample journey", () => {
  it("credits $475 on the $500 sample task (5% worker commission)", () => { expect(DEMO_BUDGET).toBe(500); expect(DEMO_NET).toBe(475); });
  it("runs for 20 seconds through the seven steps in order", () => {
    expect(DEMO_SECONDS).toBe(20);
    expect([0, 3, 6, 9, 12, 15, 18].map(demoStepAt)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(DEMO_STEPS[5].caption).toBe("$475 net earnings are credited to the professional's wallet.");
    expect(DEMO_STEPS[6].caption).toBe("Your next connection starts here.");
  });
  it("shows three interest connections, then the selected one in green, then earnings travelling to India", () => {
    expect(demoScene(7).arcs).toHaveLength(3);
    const chosen = demoScene(10).arcs.find(a => a.selected)!;
    expect(chosen.color).toBe("#34D399");
    expect(demoScene(10).arcs.filter(a => a.dim)).toHaveLength(2);
    const earn = demoScene(16);
    expect(earn.arcs).toHaveLength(1); expect(earn.arcs[0].style).toBe("stream"); expect(earn.focus.key).toBe("demo-in");
  });
  it("uses only its own illustrative ids", () => { for (const s of [0, 4, 8, 11, 13, 16, 19]) for (const m of demoScene(s).markers) expect(m.id.startsWith("demo-")).toBe(true); });
});
describe("campaign labels", () => {
  it("keeps short labels and refuses anything that could carry personal data", () => {
    expect(campaignLabel("LinkedIn")).toBe("linkedin");
    expect(campaignLabel("someone@example.com")).toBeNull();
    expect(campaignLabel("a b")).toBeNull();
    expect(campaignLabel("x".repeat(41))).toBeNull();
  });
});
