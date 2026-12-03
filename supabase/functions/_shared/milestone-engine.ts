// Deterministic milestone calculations. The AI only proposes structure (work packages, grouping, criteria);
// every hour total, allocation, date and validation here is authoritative. No imports: shared by the
// generate-blueprint function (Deno) and the app's tests.

export const MILESTONE_CONFIG = {
  version: 'calc-v1',
  maxPrice: 399, // tasks below this price are eligible (mirrors milestone_max_price())
  checkpointHours: 8,
  minMilestones: 1,
  maxMilestones: 12,
  hoursPerDay: 8,
  factor: { complexity: 0.5, skill: 0.3, uncertainty: 0.3 }, // F = 1 + max adjustment x score
  weights: { effort: 0.45, skill: 0.2, complexity: 0.15, importance: 0.1, uncertainty: 0.1 },
  confidence: { clarity: 0.3, effort: 0.25, scope: 0.2, deadline: 0.15, verifiability: 0.1 },
  presentAt: 70, // below this the plan is not finalized and clarification is requested
  cautionBelow: 85,
} as const

export type AiPackage = { id: string; title: string; description: string; output: string; base_hours: number; complexity: number; skill: number; uncertainty: number; importance: number; depends_on: string[]; milestone: number }
export type AiMilestone = { index: number; title: string; description: string; expected_output: string; acceptance_criteria: { text: string; source_quote: string }[]; evidence_requirements: string[] }
export type AiProposal = { work_packages: AiPackage[]; milestones: AiMilestone[]; confidence: { requirement_clarity: number; effort_confidence: number; scope_completeness: number; deliverable_verifiability: number }; clarifications: string[] }

export type PlannedMilestone = {
  sequence: number; title: string; description: string; expected_output: string; work_package_ids: string[]
  estimated_hours: number; allocation_cents: number; work_value: number; target_date: string | null
  acceptance_criteria: { id: string; text: string; source_quote: string }[]; evidence_requirements: string[]; depends_on: number[]
}
export type Blueprint = {
  budget_cents: number; total_hours: number; confidence: number; workload_ratio: number | null; timezone: string
  work_packages: (AiPackage & { hours: number })[]; milestones: PlannedMilestone[]
  analysis: { confidence_parts: Record<string, number>; workload: string; caution: boolean; clarifications: string[] }
}
export type BuildResult = { ok: true; blueprint: Blueprint } | { ok: false; outcome: 'needs_clarification' | 'infeasible' | 'failed'; confidence: number | null; reasons: string[] }

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0)
const round2 = (n: number) => Math.round(n * 100) / 100

export const milestoneEligible = (price: number) => Number.isFinite(price) && price > 0 && price < MILESTONE_CONFIG.maxPrice

/** H_i = H_base x F_complexity x F_skill x F_uncertainty */
export function adjustedHours(p: Pick<AiPackage, 'base_hours' | 'complexity' | 'skill' | 'uncertainty'>): number {
  const f = MILESTONE_CONFIG.factor
  return round2(Math.max(0, p.base_hours) * (1 + f.complexity * clamp01(p.complexity)) * (1 + f.skill * clamp01(p.skill)) * (1 + f.uncertainty * clamp01(p.uncertainty)))
}

/** N_target = clip(ceil(H_T / H_checkpoint), N_min, N_max) */
export function targetMilestoneCount(totalHours: number): number {
  const c = MILESTONE_CONFIG
  return Math.min(c.maxMilestones, Math.max(c.minMilestones, Math.ceil(totalHours / c.checkpointHours)))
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

/** T_i = T_0 + (cumulative hours / H_T) x (T_d - T_0) */
export function scheduleTargets(hours: number[], startMs: number, deadlineMs: number | null): (string | null)[] {
  const total = hours.reduce((a, b) => a + b, 0)
  if (deadlineMs === null || !(total > 0)) return hours.map(() => null)
  let cum = 0
  return hours.map(h => { cum += h; return new Date(startMs + (cum / total) * (deadlineMs - startMs)).toISOString() })
}

/** C = 100 x (0.30Q + 0.25E + 0.20S + 0.15D + 0.10R) */
export function confidenceScore(c: AiProposal['confidence'], ratio: number | null): number {
  const w = MILESTONE_CONFIG.confidence
  return round2(100 * (w.clarity * clamp01(c.requirement_clarity) + w.effort * clamp01(c.effort_confidence) + w.scope * clamp01(c.scope_completeness) + w.deadline * deadlineScore(ratio) + w.verifiability * clamp01(c.deliverable_verifiability)))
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

type Group = { meta: AiMilestone; packages: (AiPackage & { hours: number })[] }
const groupHours = (g: Group) => g.packages.reduce((a, p) => a + p.hours, 0)

export function buildBlueprint(input: { priceUsd: number; deadline: string | null; timezone?: string }, ai: AiProposal, nowMs: number): BuildResult {
  const fail = (reasons: string[], outcome: 'failed' | 'needs_clarification' | 'infeasible' = 'failed', confidence: number | null = null): BuildResult => ({ ok: false, outcome, confidence, reasons })
  if (!milestoneEligible(input.priceUsd)) return fail(['Milestones are available only for tasks under $399.'])
  const budget = Math.round(input.priceUsd * 100)
  const packages = (ai.work_packages ?? []).map(p => ({ ...p, hours: adjustedHours(p) }))
  if (!packages.length || !ai.milestones?.length) return fail(['The analysis returned no work packages.'])

  // Structure checks: unique ids, every package in exactly one known milestone, valid acyclic dependencies.
  const ids = new Set(packages.map(p => p.id))
  if (ids.size !== packages.length) return fail(['A work package is duplicated.'])
  const metaByIndex = new Map(ai.milestones.map(m => [m.index, m]))
  if (metaByIndex.size !== ai.milestones.length) return fail(['A milestone is duplicated.'])
  if (packages.some(p => !metaByIndex.has(p.milestone))) return fail(['A work package does not belong to a milestone.'])
  if (packages.some(p => p.depends_on.some(d => !ids.has(d) || d === p.id))) return fail(['A work package depends on work that is not in the plan.'])
  const byId = new Map(packages.map(p => [p.id, p]))
  const state = new Map<string, number>()
  const cyclic = (id: string): boolean => {
    if (state.get(id) === 1) return true
    if (state.get(id) === 2) return false
    state.set(id, 1)
    const hit = byId.get(id)!.depends_on.some(cyclic)
    state.set(id, 2)
    return hit
  }
  if (packages.some(p => cyclic(p.id))) return fail(['Work package dependencies form a loop.'])

  let groups: Group[] = [...metaByIndex.values()].sort((a, b) => a.index - b.index).map(meta => ({ meta, packages: packages.filter(p => p.milestone === meta.index) })).filter(g => g.packages.length)
  const total = round2(packages.reduce((a, p) => a + p.hours, 0))
  if (!(total > 0)) return fail(['The estimated effort is zero.'])

  // Keep to the target checkpoint count by merging the smallest milestone into its smaller neighbour.
  const target = targetMilestoneCount(total)
  while (groups.length > target) {
    let i = 0
    groups.forEach((g, k) => { if (groupHours(g) < groupHours(groups[i])) i = k })
    const j = i === 0 ? 1 : i === groups.length - 1 ? i - 1 : groupHours(groups[i - 1]) <= groupHours(groups[i + 1]) ? i - 1 : i + 1
    const [a, b] = i < j ? [groups[i], groups[j]] : [groups[j], groups[i]]
    const merged: Group = {
      packages: [...a.packages, ...b.packages],
      meta: { index: a.meta.index, title: `${a.meta.title} & ${b.meta.title}`, description: `${a.meta.description} ${b.meta.description}`.trim(), expected_output: `${a.meta.expected_output} ${b.meta.expected_output}`.trim(), acceptance_criteria: [...a.meta.acceptance_criteria, ...b.meta.acceptance_criteria], evidence_requirements: [...new Set([...a.meta.evidence_requirements, ...b.meta.evidence_requirements])] },
    }
    groups = groups.filter(g => g !== a && g !== b)
    groups.splice(Math.min(i, j), 0, merged)
  }

  const seqOf = new Map<string, number>()
  groups.forEach((g, k) => g.packages.forEach(p => seqOf.set(p.id, k + 1)))
  if (packages.some(p => p.depends_on.some(d => seqOf.get(d)! > seqOf.get(p.id)!))) return fail(['A milestone depends on work scheduled after it.'])

  // W_i = 0.45E + 0.20S + 0.15C + 0.10I + 0.10U (S, C, U weighted by hours; I is the most important deliverable).
  const w = MILESTONE_CONFIG.weights
  const hours = groups.map(g => round2(groupHours(g)))
  const avg = (g: Group, key: 'skill' | 'complexity' | 'uncertainty') => { const h = groupHours(g); return h > 0 ? g.packages.reduce((a, p) => a + clamp01(p[key]) * p.hours, 0) / h : 0 }
  const values = groups.map((g, k) => w.effort * (hours[k] / total) + w.skill * avg(g, 'skill') + w.complexity * avg(g, 'complexity') + w.importance * Math.max(...g.packages.map(p => clamp01(p.importance))) + w.uncertainty * avg(g, 'uncertainty'))
  const allocations = allocateCents(budget, values)

  const deadlineMs = input.deadline ? Date.parse(input.deadline) : null
  const ratio = workloadRatio(total, nowMs, deadlineMs)
  const targets = scheduleTargets(hours, nowMs, deadlineMs)
  const confidence = confidenceScore(ai.confidence, ratio)

  const milestones: PlannedMilestone[] = groups.map((g, k) => ({
    sequence: k + 1, title: g.meta.title.trim(), description: g.meta.description.trim(), expected_output: g.meta.expected_output.trim(),
    work_package_ids: g.packages.map(p => p.id), estimated_hours: hours[k], allocation_cents: allocations[k], work_value: Math.round(values[k] * 10000) / 10000, target_date: targets[k],
    acceptance_criteria: g.meta.acceptance_criteria.filter(c => c.text.trim()).map((c, n) => ({ id: `M${k + 1}-C${n + 1}`, text: c.text.trim(), source_quote: c.source_quote.trim() })),
    evidence_requirements: g.meta.evidence_requirements.map(e => e.trim()).filter(Boolean),
    depends_on: [...new Set(g.packages.flatMap(p => p.depends_on.map(d => seqOf.get(d)!)))].filter(s => s !== k + 1).sort((a, b) => a - b),
  }))

  // Mandatory validation before a plan may be shown.
  const problems: string[] = []
  if (milestones.reduce((a, m) => a + m.allocation_cents, 0) !== budget) problems.push('Allocations do not add up to the task price.')
  if (milestones.some(m => m.allocation_cents <= 0)) problems.push('A milestone has no value; the work is too small to split this way.')
  if (Math.abs(hours.reduce((a, b) => a + b, 0) - total) > 0.05) problems.push('Milestone hours do not match the task estimate.')
  if (milestones.some(m => !m.acceptance_criteria.length)) problems.push('A milestone has no acceptance criteria.')
  if (milestones.some(m => !m.title || !m.expected_output)) problems.push('A milestone has no measurable output.')
  if (milestones.some(m => m.acceptance_criteria.some(c => !c.source_quote))) problems.push('A criterion cannot be traced to the task brief.')
  if (problems.length) return fail(problems, 'failed', confidence)
  if (workloadLabel(ratio) === 'infeasible') return fail([`About ${total} hours of work does not fit before the deadline. A later deadline or a smaller scope is needed.`], 'infeasible', confidence)
  if (confidence < MILESTONE_CONFIG.presentAt) return fail(ai.clarifications?.length ? ai.clarifications : ['The task description is not detailed enough to plan measurable milestones.'], 'needs_clarification', confidence)

  return { ok: true, blueprint: {
    budget_cents: budget, total_hours: total, confidence, workload_ratio: ratio === null ? null : round2(ratio), timezone: input.timezone || 'UTC', work_packages: packages, milestones,
    analysis: { confidence_parts: { ...ai.confidence, deadline_feasibility: deadlineScore(ratio) }, workload: workloadLabel(ratio), caution: confidence < MILESTONE_CONFIG.cautionBelow, clarifications: ai.clarifications ?? [] },
  } }
}
