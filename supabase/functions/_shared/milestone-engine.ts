// Deterministic milestone calculations. The AI only proposes a few broad phases (title, short summary, what to hand
// over, relative effort); every allocation, date and validation here is authoritative. No imports: shared by the
// generate-blueprint function (Deno) and the app's tests.

export const MILESTONE_CONFIG = {
  version: 'calc-v3',
  largeTaskThreshold: 399, // projects/tasks above this price require at least 4 milestones
  minPhases: 2, // flexible for tasks up to $399 (does not need to be exactly 3)
  largeMinPhases: 4, // owner's rule: keep at least 4 milestones for projects/tasks above $399
  maxPhases: 8,
  hoursPerDay: 8,
  confidence: { clarity: 0.6, deadline: 0.4 },
  presentAt: 50, // below this the plan is not finalized and clarification is requested
  cautionBelow: 70,
} as const

export type AiPhase = { title: string; description: string; expected_output: string; effort: number }
export type AiProposal = { phases: AiPhase[]; total_hours: number; clarity: number; clarifications: string[] }

export type PlannedMilestone = {
  sequence: number; title: string; description: string; expected_output: string; work_package_ids: string[]
  estimated_hours: number; allocation_cents: number; work_value: number; target_date: string | null
  acceptance_criteria: { id: string; text: string; source_quote: string }[]; evidence_requirements: string[]; depends_on: number[]
}
export type Blueprint = {
  budget_cents: number; total_hours: number; confidence: number; workload_ratio: number | null; timezone: string
  work_packages: never[]; milestones: PlannedMilestone[]
  analysis: { confidence_parts: Record<string, number>; workload: string; caution: boolean; clarifications: string[] }
}
export type BuildResult = { ok: true; blueprint: Blueprint } | { ok: false; outcome: 'needs_clarification' | 'infeasible' | 'failed'; confidence: number | null; reasons: string[] }

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0)
const round2 = (n: number) => Math.round(n * 100) / 100

export const milestoneEligible = (price: number) => Number.isFinite(price) && price > 0

/** Minimum milestones required for a given budget: at least 4 above $399, flexible (2+) up to $399. */
export const minPhasesForPrice = (priceUsd: number) =>
  priceUsd > MILESTONE_CONFIG.largeTaskThreshold ? MILESTONE_CONFIG.largeMinPhases : MILESTONE_CONFIG.minPhases

/** Most phases a task may have: at least the price floor, plus extra phases when the deadline allows, capped at maxPhases. */
export function phaseLimit(startMs: number, deadlineMs: number | null, priceUsd = 0): number {
  const c = MILESTONE_CONFIG
  const floor = minPhasesForPrice(priceUsd)
  if (deadlineMs === null) return c.maxPhases
  return Math.min(c.maxPhases, Math.max(floor, Math.floor((deadlineMs - startMs) / 86_400_000)))
}

/** Exact split in minor units: round down, then hand the leftover cents to the largest fractional remainders. */
export function allocateCents(budgetCents: number, weights: number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0)
  if (!Number.isInteger(budgetCents) || budgetCents <= 0 || !weights.length || !(total > 0) || weights.some(w => !(w >= 0))) throw new Error('Invalid allocation input')
  const exact = weights.map(w => (budgetCents * w) / total)
  const out = exact.map(Math.floor)
  let left = budgetCents - out.reduce((a, b) => a + b, 0)
  const order = exact.map((e, i) => ({ i, frac: e - Math.floor(e) })).sort((a, b) => b.frac - a.frac || a.i - b.i)
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) out[order[k].i]++
  return out
}

/** R_load = H_T / (d x h); null when the task has no deadline. */
export function workloadRatio(totalHours: number, startMs: number, deadlineMs: number | null): number | null {
  if (deadlineMs === null) return null
  const days = (deadlineMs - startMs) / 86_400_000
  if (days <= 0) return Infinity
  return totalHours / (days * MILESTONE_CONFIG.hoursPerDay)
}
export function workloadLabel(ratio: number | null): 'no deadline' | 'comfortable' | 'reasonable' | 'tight' | 'infeasible' {
  if (ratio === null) return 'no deadline'
  return ratio < 0.7 ? 'comfortable' : ratio <= 0.85 ? 'reasonable' : ratio <= 1 ? 'tight' : 'infeasible'
}
const deadlineScore = (ratio: number | null) => ({ 'no deadline': 1, comfortable: 1, reasonable: 0.8, tight: 0.6, infeasible: 0 })[workloadLabel(ratio)]

/** T_i = T_0 + (cumulative hours / H_T) x (T_d - T_0): each phase is due in proportion to its share, the last on the deadline. */
export function scheduleTargets(hours: number[], startMs: number, deadlineMs: number | null): (string | null)[] {
  const total = hours.reduce((a, b) => a + b, 0)
  if (deadlineMs === null || !(total > 0)) return hours.map(() => null)
  let cum = 0
  return hours.map(h => { cum += h; return new Date(startMs + (cum / total) * (deadlineMs - startMs)).toISOString() })
}

/** C = 100 x (0.6 x brief clarity + 0.4 x deadline feasibility) */
export function confidenceScore(clarity: number, ratio: number | null): number {
  const w = MILESTONE_CONFIG.confidence
  return round2(100 * (w.clarity * clamp01(clarity) + w.deadline * deadlineScore(ratio)))
}

/** S_i = A_i x V_i ; E = sum S_i. A suggestion for dispute review only, never a payment. */
export function suggestedValuation(items: { allocation_cents: number; completion: number }[]): number {
  return items.reduce((sum, m) => sum + Math.round(m.allocation_cents * clamp01(m.completion)), 0)
}

/** Stable JSON (sorted keys) so the same plan always produces the same fingerprint. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.keys(value as object).sort().map(k => `${JSON.stringify(k)}:${canonicalJson((value as Record<string, unknown>)[k])}`).join(',')}}`
  return JSON.stringify(value ?? null)
}

export function buildBlueprint(input: { priceUsd: number; deadline: string | null; timezone?: string }, ai: AiProposal, nowMs: number): BuildResult {
  const fail = (reasons: string[], outcome: 'failed' | 'needs_clarification' | 'infeasible' = 'failed', confidence: number | null = null): BuildResult => ({ ok: false, outcome, confidence, reasons })
  if (!milestoneEligible(input.priceUsd)) return fail(['Enter a positive task price to prepare milestones.'])
  const budget = Math.round(input.priceUsd * 100)
  const c = MILESTONE_CONFIG
  const minPhases = minPhasesForPrice(input.priceUsd)
  let phases = (ai.phases ?? []).map(p => ({ title: p.title.trim(), description: p.description.trim(), expected_output: p.expected_output.trim(), effort: Math.max(0, Number(p.effort) || 0) }))
  if (phases.length < minPhases) return fail([`A plan needs at least ${minPhases} phases.`])
  if (phases.some(p => !p.title || !p.expected_output || !(p.effort > 0))) return fail(['A phase has no title, hand-over or share of the work.'])
  const total = round2(Number(ai.total_hours))
  if (!(total > 0)) return fail(['The estimated effort is zero.'])

  // Keep to the phase limit by merging the smallest phase into its smaller neighbour.
  const deadlineMs = input.deadline ? Date.parse(input.deadline) : null
  const limit = phaseLimit(nowMs, deadlineMs, input.priceUsd)
  while (phases.length > limit) {
    let i = 0
    phases.forEach((p, k) => { if (p.effort < phases[i].effort) i = k })
    const j = i === 0 ? 1 : i === phases.length - 1 ? i - 1 : phases[i - 1].effort <= phases[i + 1].effort ? i - 1 : i + 1
    const [a, b] = i < j ? [phases[i], phases[j]] : [phases[j], phases[i]]
    const merged = { title: `${a.title} & ${b.title}`, description: `${a.description} ${b.description}`.trim(), expected_output: `${a.expected_output} ${b.expected_output}`.trim(), effort: a.effort + b.effort }
    phases = [...phases.slice(0, Math.min(i, j)), merged, ...phases.slice(Math.max(i, j) + 1)]
  }

  const effort = phases.reduce((a, p) => a + p.effort, 0)
  const shares = phases.map(p => p.effort / effort)
  const hours = shares.map(s => round2(total * s))
  const allocations = allocateCents(budget, shares)
  const ratio = workloadRatio(total, nowMs, deadlineMs)
  const targets = scheduleTargets(shares, nowMs, deadlineMs)
  const confidence = confidenceScore(ai.clarity, ratio)

  const milestones: PlannedMilestone[] = phases.map((p, k) => ({
    sequence: k + 1, title: p.title, description: p.description, expected_output: p.expected_output,
    work_package_ids: [], estimated_hours: hours[k], allocation_cents: allocations[k], work_value: Math.round(shares[k] * 10000) / 10000, target_date: targets[k],
    // One check per phase: the hand-over itself. The worker uploads it as a link or a file.
    acceptance_criteria: [{ id: `P${k + 1}`, text: p.expected_output, source_quote: '' }], evidence_requirements: [], depends_on: [],
  }))

  if (milestones.reduce((a, m) => a + m.allocation_cents, 0) !== budget) return fail(['Allocations do not add up to the task price.'], 'failed', confidence)
  if (milestones.some(m => m.allocation_cents <= 0)) return fail(['A phase has no value; the work is too small to split this way.'], 'failed', confidence)
  if (workloadLabel(ratio) === 'infeasible') return fail([`About ${total} hours of work does not fit before the deadline. A later deadline or a smaller scope is needed.`], 'infeasible', confidence)
  if (confidence < c.presentAt) return fail(ai.clarifications?.length ? ai.clarifications : ['The task description is not detailed enough to plan the work in phases.'], 'needs_clarification', confidence)

  return { ok: true, blueprint: {
    budget_cents: budget, total_hours: total, confidence, workload_ratio: ratio === null ? null : round2(ratio), timezone: input.timezone || 'UTC', work_packages: [], milestones,
    analysis: { confidence_parts: { clarity: clamp01(ai.clarity), deadline_feasibility: deadlineScore(ratio) }, workload: workloadLabel(ratio), caution: confidence < c.cautionBelow, clarifications: ai.clarifications ?? [] },
  } }
}
