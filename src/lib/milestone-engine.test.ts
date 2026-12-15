import { describe, expect, it } from "vitest";
import { MILESTONE_CONFIG, allocateCents, buildBlueprint, canonicalJson, confidenceScore, milestoneEligible, minPhasesForPrice, phaseLimit, scheduleTargets, suggestedValuation, workloadLabel, workloadRatio, type AiProposal } from "../../supabase/functions/_shared/milestone-engine";
import { canRequestMilestoneRevision, canReviewMilestone, canSubmitMilestone, isFinalPhase, phaseProgress, phaseUploadReady, taskTrack } from "./milestones";

const NOW = Date.parse("2026-12-01T00:00:00Z");
const DAY = 86_400_000;
const phase = (n: number, effort = 1) => ({ title: `P${n}`, description: "d", expected_output: `o${n}`, effort });
const proposal = (over: Partial<AiProposal> = {}): AiProposal => ({ phases: [phase(1, 2), phase(2, 5), phase(3, 3)], total_hours: 16, clarity: 1, clarifications: [], ...over });

describe("milestone eligibility", () => {
  it("covers fixed-price tasks of any positive price", () => {
    expect(milestoneEligible(0)).toBe(false);
    expect(milestoneEligible(-10)).toBe(false);
    expect(milestoneEligible(398.99)).toBe(true);
    expect(milestoneEligible(399)).toBe(true);
    expect(milestoneEligible(400)).toBe(true);
    expect(milestoneEligible(1200)).toBe(true);
    expect(milestoneEligible(25000)).toBe(true);
  });
});

describe("phase count", () => {
  it("uses flexible phase counts up to $399 and keeps at least 4 milestones above $399, up to 8", () => {
    expect(minPhasesForPrice(250)).toBe(2);
    expect(minPhasesForPrice(399)).toBe(2);
    expect(minPhasesForPrice(399.01)).toBe(4);
    expect(minPhasesForPrice(1200)).toBe(4);
    expect(phaseLimit(NOW, NOW + DAY, 250)).toBe(2);
    expect(phaseLimit(NOW, NOW + DAY, 500)).toBe(4);
    expect(phaseLimit(NOW, NOW + 4 * DAY, 250)).toBe(4);
    expect(phaseLimit(NOW, NOW + 30 * DAY, 1200)).toBe(8);
    expect(phaseLimit(NOW, null, 1200)).toBe(8);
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
  it("weights brief clarity 60 and deadline feasibility 40", () => {
    expect(confidenceScore(1, null)).toBe(100);
    expect(confidenceScore(0, null)).toBe(40);
    expect(confidenceScore(1, 2)).toBe(60);
  });
});

describe("blueprint", () => {
  const input = { priceUsd: 250, deadline: new Date(NOW + 10 * DAY).toISOString() };
  it("builds three phases whose values equal the task price and whose last due date is the deadline", () => {
    const r = buildBlueprint(input, proposal(), NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.blueprint.milestones.map(m => m.sequence)).toEqual([1, 2, 3]);
    expect(r.blueprint.milestones.map(m => m.allocation_cents)).toEqual([5_000, 12_500, 7_500]);
    expect(r.blueprint.milestones[0].target_date).toBe(new Date(NOW + 2 * DAY).toISOString());
    expect(r.blueprint.milestones[2].target_date).toBe(input.deadline);
    expect(r.blueprint.milestones[1].acceptance_criteria).toEqual([{ id: "P2", text: "o2", source_quote: "" }]);
  });
  it("allows flexible phase counts (2+) up to $399 and requires at least 4 phases above $399", () => {
    expect(buildBlueprint(input, proposal({ phases: [phase(1)] }), NOW)).toMatchObject({ ok: false, outcome: "failed" });
    const two = buildBlueprint(input, proposal({ phases: [phase(1, 2), phase(2, 3)] }), NOW);
    expect(two.ok && two.blueprint.milestones.length).toBe(2);
    const largeShort = buildBlueprint({ ...input, priceUsd: 500 }, proposal(), NOW);
    expect(largeShort).toMatchObject({ ok: false, outcome: "failed" });
    const fourPhases = [phase(1, 2), phase(2, 3), phase(3, 3), phase(4, 2)];
    const large = buildBlueprint({ ...input, priceUsd: 1200 }, proposal({ phases: fourPhases }), NOW);
    expect(large.ok && large.blueprint.milestones.length).toBe(4);
    expect(large.ok && large.blueprint.milestones.reduce((a, m) => a + m.allocation_cents, 0)).toBe(120_000);
  });
  it("merges extra phases down to what the deadline allows", () => {
    const five = [phase(1, 3), phase(2, 1), phase(3, 3), phase(4, 1), phase(5, 3)];
    const short = buildBlueprint({ priceUsd: 250, deadline: new Date(NOW + 3 * DAY).toISOString() }, proposal({ phases: five }), NOW);
    expect(short.ok && short.blueprint.milestones.length).toBe(3);
    expect(short.ok && short.blueprint.milestones.reduce((a, m) => a + m.allocation_cents, 0)).toBe(25_000);
    const long = buildBlueprint(input, proposal({ phases: five }), NOW);
    expect(long.ok && long.blueprint.milestones.length).toBe(5);
  });
  it("supports tasks at $399 and high-value complex projects above $399", () => {
    expect(buildBlueprint({ ...input, priceUsd: 399 }, proposal(), NOW).ok).toBe(true);
    const complex = buildBlueprint({ priceUsd: 5000, deadline: new Date(NOW + 20 * DAY).toISOString() }, proposal({ phases: [phase(1), phase(2), phase(3), phase(4), phase(5), phase(6)], total_hours: 100 }), NOW);
    expect(complex.ok && complex.blueprint.milestones.length).toBe(6);
  });
  it("asks for clarification only when the description says almost nothing", () => {
    expect(buildBlueprint(input, proposal({ clarity: 0.1, clarifications: ["Which format?"] }), NOW)).toMatchObject({ ok: false, outcome: "needs_clarification", reasons: ["Which format?"] });
    expect(buildBlueprint(input, proposal({ clarity: 0.4 }), NOW).ok).toBe(true);
  });
  it("does not compress work that cannot fit before the deadline", () => {
    const r = buildBlueprint({ priceUsd: 250, deadline: new Date(NOW + DAY).toISOString() }, proposal(), NOW);
    expect(r).toMatchObject({ ok: false, outcome: "infeasible" });
  });
  it("marks plans from a thin description for caution", () => {
    const r = buildBlueprint(input, proposal({ clarity: 0.4 }), NOW); // 64
    expect(r.ok && r.blueprint.analysis.caution).toBe(true);
    expect(MILESTONE_CONFIG.presentAt).toBe(50);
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
  it("lets the worker upload only on an agreed plan while the task is in progress", () => {
    expect(canSubmitMilestone({ status: "pending", sequence: 1 }, "agreed", "locked")).toBe(true);
    expect(canSubmitMilestone({ status: "revision_requested", sequence: 1 }, "agreed", "submitted")).toBe(true);
    expect(canSubmitMilestone({ status: "pending", sequence: 1 }, "proposed", "locked")).toBe(false);
    expect(canSubmitMilestone({ status: "verified", sequence: 1 }, "agreed", "locked")).toBe(false);
    expect(canSubmitMilestone({ status: "pending", sequence: 1 }, "agreed", "approved")).toBe(false);
  });
  it("opens phases in order: phase 2 after phase 1 is uploaded, without waiting for the client", () => {
    const fresh = [{ status: "pending", sequence: 1 }, { status: "pending", sequence: 2 }, { status: "pending", sequence: 3 }];
    expect(canSubmitMilestone(fresh[1], "agreed", "locked", fresh)).toBe(false);
    const one = [{ status: "submitted", sequence: 1 }, fresh[1], fresh[2]];
    expect(canSubmitMilestone(one[1], "agreed", "locked", one)).toBe(true);
    expect(canSubmitMilestone(one[2], "agreed", "locked", one)).toBe(false);
    expect(isFinalPhase(one[2], one)).toBe(true);
    expect(isFinalPhase(one[1], one)).toBe(false);
  });
  it("needs a link or a file on every phase before it can be marked complete", () => {
    expect(phaseProgress([{ status: "verified" }, { status: "submitted" }, { status: "revision_requested" }, { status: "pending" }])).toEqual({ done: 2, total: 4, percent: 50 });
    expect(phaseProgress([])).toEqual({ done: 0, total: 0, percent: 0 });
    expect(phaseUploadReady("", false)).toBe(false);
    expect(phaseUploadReady("https://example.com/work", false)).toBe(true);
    expect(phaseUploadReady("  ", true)).toBe(true);
  });
  it("includes two revision rounds and never forces acceptance after them", () => {
    expect(canRequestMilestoneRevision({ status: "submitted", revision_rounds_used: 1 }, "locked")).toBe(true);
    expect(canRequestMilestoneRevision({ status: "submitted", revision_rounds_used: 2 }, "locked")).toBe(false);
    expect(canReviewMilestone({ status: "submitted" }, "locked")).toBe(true);
    expect(canReviewMilestone({ status: "pending" }, "locked")).toBe(false);
  });

  it("fills a phase dot and flags it for review as soon as the worker completes it", () => {
    const track = taskTrack("locked", [{ sequence: 2, title: "Build", status: "pending" }, { sequence: 1, title: "Draft", status: "submitted" }]);
    expect(track.steps.map(s => [s.filled, s.review])).toEqual([[true, true], [false, false]]);
    expect(track.reviewNeeded).toBe(true);
    const checked = taskTrack("locked", [{ sequence: 1, title: "Draft", status: "verified" }, { sequence: 2, title: "Build", status: "revision_requested" }]);
    expect(checked.steps.map(s => [s.filled, s.review, s.revision])).toEqual([[true, false, false], [false, false, true]]);
    expect(checked.reviewNeeded).toBe(false);
  });
  it("uses the task's stages when there is no plan and flags submitted work", () => {
    expect(taskTrack("open").steps.filter(s => s.filled)).toHaveLength(1);
    expect(taskTrack("locked").reviewNeeded).toBe(false);
    const submitted = taskTrack("submitted");
    expect(submitted.steps.filter(s => s.filled)).toHaveLength(3);
    expect(submitted.reviewNeeded).toBe(true);
  });
  it("marks disputed tasks with a disputed step with or without a phase plan", () => {
    const staged = taskTrack("disputed");
    expect(staged.disputed).toBe(true);
    expect(staged.steps.map(s => Boolean(s.disputed))).toEqual([false, false, false, true]);
    const partial = taskTrack("disputed", [{ sequence: 1, title: "Draft", status: "verified" }, { sequence: 2, title: "Final", status: "pending" }]);
    expect(partial.steps.map(s => Boolean(s.disputed))).toEqual([false, true]);
    const allDone = taskTrack("disputed", [{ sequence: 1, title: "Draft", status: "verified" }, { sequence: 2, title: "Final", status: "submitted" }]);
    expect(allDone.steps.map(s => Boolean(s.disputed))).toEqual([false, true]);
  });
});
