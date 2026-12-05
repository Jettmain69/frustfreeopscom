// What the AI is asked for when a milestone plan is generated. Bump PROMPT_VERSION on any change: it is stored with every plan.
import { MILESTONE_CONFIG } from './milestone-engine.ts'

export const PROMPT_VERSION = 'blueprint-prompt-v2'

const str = { type: 'string' }
const obj = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
export const SCHEMA = obj({
  phases: { type: 'array', items: obj({ title: str, description: str, expected_output: str, effort: { type: 'number' } }) },
  total_hours: { type: 'number' },
  clarity: { type: 'number' },
  clarifications: { type: 'array', items: str },
})

export const INSTRUCTIONS = `You split a freelance task into a few broad phases for a task marketplace. Return JSON only, matching the schema.

Rules:
- Use only what the client wrote. Never add deliverables, tools or requirements the client did not ask for.
- Phases: ${MILESTONE_CONFIG.minPhases} phases by default, in working order, ending with the final delivery. Use more (at most ${MILESTONE_CONFIG.maxPhases}) only when the project is clearly large and the deadline is long enough for extra check-ins. Never fewer than ${MILESTONE_CONFIG.minPhases}.
- Keep each phase broad. Do not list steps, methods, tools, schedules or detailed requirements: the worker decides how and when to do the work.
- title: 2 to 6 words. description: one short sentence on what this phase covers. expected_output: one short sentence on what the worker shares at the end of the phase (a link or files).
- effort: this phase's share of the whole work as a number from 1 to 10. Do not output money, dates or percentages; they are calculated separately.
- total_hours: a rough estimate of the hours a competent freelancer needs for the whole task.
- clarity (0 to 1): how well the description tells a worker what to deliver. Only a description that says almost nothing scores below 0.3.
- clarifications: up to 3 short questions for the client, only when clarity is low; otherwise empty.
- Write in plain English.`
