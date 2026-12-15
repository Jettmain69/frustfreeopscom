// Which email a stored row becomes. Text comes only from the row, never from the request.
export type Source = 'task' | 'quote' | 'direct' | 'support'
export type Row = Record<string, unknown>
export type Planned = { userId: string; template: string; data: Record<string, string>; key: string }

const text = (v: unknown, max: number) => String(v ?? '').slice(0, max)
const stamp = (v: unknown) => { const t = Date.parse(String(v ?? '')); return Number.isFinite(t) ? t : 0 }
// Chat alerts are named by their wording so new kinds need no list here.
const isChat = (row: Row) => /message|reply/i.test(String(row.kind ?? ''))

export function emailFor(source: Source, row: Row | null, ticket?: Row | null): Planned | null {
  if (!row) return null
  if (source === 'task' || source === 'quote') {
    if (row.read_at || row.cleared_at) return null
    const userId = String((source === 'task' ? row.worker_id : row.user_id) ?? '')
    if (!userId) return null
    return {
      userId,
      template: isChat(row) ? 'chat-message' : 'notification',
      data: { title: text(row.title, 200), message: text(row.body, 500), path: source === 'task' ? '/dashboard' : '/quotes' },
      // A re-fired alert has a new time, so it is a new email; a retry of the same one is not.
      key: `${source}-${row.id}-${stamp(row.created_at)}`,
    }
  }
  if (source === 'direct') {
    if (!row.from_staff || row.read_at || !row.member_id) return null
    return { userId: String(row.member_id), template: 'team-message', data: {}, key: `direct-${row.id}` }
  }
  if (!ticket?.user_id || ticket.user_id === row.author_id) return null
  return {
    userId: String(ticket.user_id),
    template: 'support-reply',
    data: { ticketCode: text(ticket.ticket_code, 40), subject: text(ticket.subject, 200) },
    key: `support-${row.id}`,
  }
}
