import { describe, expect, it } from "vitest";
import { MILESTONE_CONFIG, adjustedHours, allocateCents, buildBlueprint, canonicalJson, confidenceScore, milestoneEligible, scheduleTargets, suggestedValuation, targetMilestoneCount, workloadLabel, workloadRatio, type AiProposal } from "../../supabase/functions/_shared/milestone-engine";
import { canRequestMilestoneRevision, canReviewMilestone, canSubmitMilestone } from "./milestones";

const NOW = Date.parse("2026-12-01T00:00:00Z");
const pkg = (id: string, milestone: number, base_hours: number, depends_on: string[] = []) => ({ id, title: id, description: "", output: "", base_hours, complexity: 0, skill: 0, uncertainty: 0, importance: 0.5, depends_on, milestone });
const ms = (index: number) => ({ index, title: `M${index}`, description: "d", expected_output: "o", acceptance_criteria: [{ text: "c", source_quote: "q" }], evidence_requirements: ["link"] });
const sure = { requirement_clarity: 1, effort_confidence: 1, scope_completeness: 1, deliverable_verifiability: 1 };
const proposal = (over: Partial<AiProposal> = {}): AiProposal => ({ work_packages: [pkg("wp1", 1, 6), pkg("wp2", 2, 10, ["wp1"])], milestones: [ms(1), ms(2)], confidence: sure, clarifications: [], ...over });

describe("milestone eligibility", () => {
  it("covers only tasks below $399", () => {
    expect(milestoneEligible(398.99)).toBe(true);
    expect(milestoneEligible(399)).toBe(false);
    expect(milestoneEligible(1200)).toBe(false);
  });
});

describe("effort and milestone count", () => {
  it("adjusts base hours by complexity, skill and uncertainty", () => {
    expect(adjustedHours({ base_hours: 4, complexity: 0, skill: 0, uncertainty: 0 })).toBe(4);
    expect(adjustedHours({ base_hours: 4, complexity: 0.5, skill: 1 / 3, uncertainty: 1 / 3 })).toBe(6.05); // 4 x 1.25 x 1.10 x 1.10
  });
  it("targets one checkpoint per 8 hours, between 1 and 12", () => {
    expect(targetMilestoneCount(2)).toBe(1);
    expect(targetMilestoneCount(8)).toBe(1);
    expect(targetMilestoneCount(8.5)).toBe(2);
    expect(targetMilestoneCount(500)).toBe(12);
  });
});

describe("budget allocation", () => {
  it("matches the document's example split", () => {
    expect(allocateCents(1_000_000, [10, 35, 28, 17, 10])).toEqual([100_000, 350_000, 280_000, 170_000, 100_000]);
  });
  it("always adds up to the budget exactly, giving leftover cents to the largest remainders", () => {
    expect(allocateCents(10_000, [1, 1, 1])).toEqual([3334, 3333, 3333]);
    for (const budget of [500, 9_999, 39_899]) expect(allocateCents(budget, [0.31, 0.2, 0.49, 0.07]).reduce((a, b) => a + b, 0)).toBe(budget);
  });
});

describe("deadline and schedule", () => {
  it("rates the workload against 8 working hours a day", () => {
    const tenDays = NOW + 10 * 86_400_000;
    expect(workloadLabel(workloadRatio(40, NOW, tenDays))).toBe("comfortable"); // 0.5
    expect(workloadLabel(workloadRatio(64, NOW, tenDays))).toBe("reasonable"); // 0.8
    expect(workloadLabel(workloadRatio(76, NOW, tenDays))).toBe("tight"); // 0.95
    expect(workloadLabel(workloadRatio(90, NOW, tenDays))).toBe("infeasible");
    expect(workloadLabel(workloadRatio(1, NOW, NOW - 1))).toBe("infeasible");
  });
  it("spreads target dates by cumulative hours and ends on the deadline", () => {
    const end = NOW + 4 * 86_400_000;
    expect(scheduleTargets([1, 3], NOW, end)).toEqual([new Date(NOW + 86_400_000).toISOString(), new Date(end).toISOString()]);
  });
});

describe("confidence", () => {
  it("weights clarity 30, effort 25, scope 20, deadline 15, verifiability 10", () => {
    expect(confidenceScore(sure, null)).toBe(100);
    expect(confidenceScore({ ...sure, requirement_clarity: 0 }, null)).toBe(70);
    expect(confidenceScore(sure, 2)).toBe(85);
  });
});

describe("blueprint", () => {
  const input = { priceUsd: 250, deadline: new Date(NOW + 10 * 86_400_000).toISOString() };
  it("builds a plan whose allocations equal the task price", () => {
    const r = buildBlueprint(input, proposal(), NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.blueprint.milestones).toHaveLength(2);
    expect(r.blueprint.milestones.reduce((a, m) => a + m.allocation_cents, 0)).toBe(25_000);
    expect(r.blueprint.milestones[1].allocation_cents).toBeGreaterThan(r.blueprint.milestones[0].allocation_cents);
    expect(r.blueprint.milestones[1].depends_on).toEqual([1]);
    expect(r.blueprint.milestones[1].target_date).toBe(input.deadline);
    expect(r.blueprint.total_hours).toBe(16);
  });
  it("merges a small task into one milestone", () => {
    const r = buildBlueprint(input, proposal({ work_packages: [pkg("wp1", 1, 2), pkg("wp2", 2, 3, ["wp1"])] }), NOW);
    expect(r.ok && r.blueprint.milestones.length).toBe(1);
    expect(r.ok && r.blueprint.milestones[0].allocation_cents).toBe(25_000);
  });
  it("refuses tasks at or above $399", () => {
    expect(buildBlueprint({ ...input, priceUsd: 399 }, proposal(), NOW).ok).toBe(false);
  });
  it("does not finalize a plan below 70 confidence and asks for clarification", () => {
    const r = buildBlueprint(input, proposal({ confidence: { ...sure, requirement_clarity: 0.2, scope_completeness: 0.3 }, clarifications: ["Which format?"] }), NOW);
    expect(r).toMatchObject({ ok: false, outcome: "needs_clarification", reasons: ["Which format?"] });
  });
  it("does not compress work that cannot fit before the deadline", () => {
    const r = buildBlueprint({ priceUsd: 250, deadline: new Date(NOW + 86_400_000).toISOString() }, proposal(), NOW);
    expect(r).toMatchObject({ ok: false, outcome: "infeasible" });
  });
  it("rejects loops, unknown dependencies and work that depends on a later milestone", () => {
    expect(buildBlueprint(input, proposal({ work_packages: [pkg("wp1", 1, 6, ["wp2"]), pkg("wp2", 2, 10, ["wp1"])] }), NOW).ok).toBe(false);
    expect(buildBlueprint(input, proposal({ work_packages: [pkg("wp1", 1, 6, ["nope"]), pkg("wp2", 2, 10)] }), NOW).ok).toBe(false);
    expect(buildBlueprint(input, proposal({ work_packages: [pkg("wp1", 1, 6, ["wp2"]), pkg("wp2", 2, 10)] }), NOW).ok).toBe(false);
  });
  it("marks plans between 70 and 84 confidence for caution", () => {
    const r = buildBlueprint(input, proposal({ confidence: { ...sure, requirement_clarity: 0.4 } }), NOW); // 82
    expect(r.ok && r.blueprint.analysis.caution).toBe(true);
    expect(MILESTONE_CONFIG.presentAt).toBe(70);
  });
  it("fingerprints the same plan the same way whatever the key order", () => {
    expect(canonicalJson({ b: 1, a: [{ d: 2, c: 3 }] })).toBe(canonicalJson({ a: [{ c: 3, d: 2 }], b: 1 }));
  });
});

describe("dispute valuation", () => {
  it("values each milestone at allocation x verified completion (document example: 3,800 of 10,000)", () => {
    expect(suggestedValuation([{ allocation_cents: 100_000, completion: 1 }, { allocation_cents: 350_000, completion: 0.8 }, { allocation_cents: 280_000, completion: 0 }, { allocation_cents: 170_000, completion: 0 }, { allocation_cents: 100_000, completion: 0 }])).toBe(380_000);
  });
});

describe("milestone actions", () => {
  it("lets the worker submit only on an agreed plan while the task is in progress", () => {
    expect(canSubmitMilestone({ status: "pending" }, "agreed", "locked")).toBe(true);
    expect(canSubmitMilestone({ status: "revision_requested" }, "agreed", "submitted")).toBe(true);
    expect(canSubmitMilestone({ status: "pending" }, "proposed", "locked")).toBe(false);
    expect(canSubmitMilestone({ status: "verified" }, "agreed", "locked")).toBe(false);
    expect(canSubmitMilestone({ status: "pending" }, "agreed", "approved")).toBe(false);
  });
  it("includes two revision rounds and never forces acceptance after them", () => {
    expect(canRequestMilestoneRevision({ status: "submitted", revision_rounds_used: 1 }, "locked")).toBe(true);
    expect(canRequestMilestoneRevision({ status: "submitted", revision_rounds_used: 2 }, "locked")).toBe(false);
    expect(canReviewMilestone({ status: "submitted" }, "locked")).toBe(true);
    expect(canReviewMilestone({ status: "pending" }, "locked")).toBe(false);
  });
});
