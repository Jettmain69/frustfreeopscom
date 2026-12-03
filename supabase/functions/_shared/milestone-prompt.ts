// What the AI is asked for when a milestone plan is generated. Bump PROMPT_VERSION on any change: it is stored with every plan.
import { MILESTONE_CONFIG } from './milestone-engine.ts'

export const PROMPT_VERSION = 'blueprint-prompt-v1'

const num01 = { type: 'number', minimum: 0, maximum: 1 }
const str = { type: 'string' }
const obj = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
export const SCHEMA = obj({
  work_packages: { type: 'array', items: obj({ id: str, title: str, description: str, output: str, base_hours: { type: 'number' }, complexity: num01, skill: num01, uncertainty: num01, importance: num01, depends_on: { type: 'array', items: str }, milestone: { type: 'integer' } }) },
  milestones: { type: 'array', items: obj({ index: { type: 'integer' }, title: str, description: str, expected_output: str, acceptance_criteria: { type: 'array', items: obj({ text: str, source_quote: str }) }, evidence_requirements: { type: 'array', items: str } }) },
  confidence: obj({ requirement_clarity: num01, effort_confidence: num01, scope_completeness: num01, deliverable_verifiability: num01 }),
  clarifications: { type: 'array', items: str },
})

export const INSTRUCTIONS = `You plan freelance work for a task marketplace. Break the client's task into work packages and group them into milestones. Return JSON only, matching the schema.

Rules:
- Use only what the client wrote. Never add deliverables, tools or requirements the client did not ask for.
- Work packages: the concrete steps needed to deliver the task, in working order. Give each an id like "wp1", a base_hours estimate for a competent freelancer (do not inflate it for difficulty), and scores from 0 to 1 for complexity, skill (specialist skill needed), uncertainty and importance (how central its output is to what the client asked for). depends_on lists ids of packages that must finish first; a package may only depend on packages in the same or an earlier milestone. Never create loops.
- Milestones: each is a measurable, verifiable result the client can check, not an amount of time. Number them from 1 in working order and put every work package in exactly one milestone (its "milestone" field). Use about one milestone per ${MILESTONE_CONFIG.checkpointHours} hours of adjusted effort, at least 1 and at most ${MILESTONE_CONFIG.maxMilestones}; a small task should have a single milestone. Do not split evenly for its own sake and merge trivial steps.
- Acceptance criteria: 1 to 6 per milestone, each objectively checkable. source_quote must be the exact words from the task that the criterion comes from.
- Evidence requirements: what the worker should hand over to show the milestone is done (for example a preview link, files, screenshots).
- Do not output money, dates or percentages; they are calculated separately.
- confidence (0 to 1 each): requirement_clarity (how clear the task is), effort_confidence (how sure you are of the hours), scope_completeness (whether the task says everything needed to deliver it), deliverable_verifiability (how checkable the results are). Be honest: a vague one-line task scores low.
- clarifications: up to 5 short questions the client should answer to make the plan reliable; empty if none.
- Write titles, descriptions and criteria in plain English.`

