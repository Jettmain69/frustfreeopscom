import { WHOP_API_BASE, WHOP_MODE } from './whop-env.ts'

export const whopKey = () => WHOP_MODE === 'sandbox' ? (Deno.env.get('WHOP_SANDBOX_ACCOUNT_API_KEY') || Deno.env.get('WHOP_API_KEY')) : (Deno.env.get('WHOP_LIVE_ACCOUNT_API_KEY') || Deno.env.get('WHOP_API_KEY'))

export class WhopError extends Error { constructor(public status: number, message: string) { super(message) } }

// Never log response bodies: they can contain bank details.
export async function whop(path: string, key: string, init: RequestInit = {}) {
  const res = await fetch(`${WHOP_API_BASE}${path}`, { ...init, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Api-Version-Date': '2026-11-25', ...init.headers } })
  const text = await res.text()
  if (!res.ok) {
    let msg = `Whop request failed (${res.status})`
    let kind = ''
    try { const e = JSON.parse(text)?.error; if (typeof e?.message === 'string') msg = e.message; if (typeof e?.type === 'string') kind = e.type } catch { /* ignore */ }
    // Only Whop's own error type and message are logged, never the full body.
    console.error(`Whop ${init.method ?? 'GET'} ${path.split('?')[0]} failed [${res.status}] ${kind} ${msg.slice(0, 300)}`)
    throw new WhopError(res.status, msg)
  }
  return text ? JSON.parse(text) : {}
}

export type PayoutMethod = { id: string; is_default?: boolean; status?: string }
export const pickPayoutMethod = (methods: PayoutMethod[]) => {
  const usable = methods.filter(m => typeof m.id === 'string' && !['disabled', 'deleted', 'failed', 'inactive'].includes(String(m.status ?? '')))
  return usable.find(m => m.is_default) ?? usable[0] ?? null
}
export const payoutOutcome = (status: unknown): 'completed' | 'failed' | 'processing' =>
  status === 'completed' ? 'completed' : ['failed', 'canceled', 'denied', 'reversed'].includes(String(status)) ? 'failed' : 'processing'
