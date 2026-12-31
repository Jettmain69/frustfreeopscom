/**
 * What a live ring says: whose bell rang and what kind of thing changed (the trigger's name from ring_users, never data).
 * "all" means anything may have changed: a reconnect, a return to the tab, or a ring without a kind.
 */
export type Ring = "all" | `own:${string}` | `board:${string}`;

export function ringFrom(board: boolean, payload: unknown): Ring {
  const scope = (payload as { scope?: unknown } | null | undefined)?.scope;
  return typeof scope === "string" && scope ? `${board ? "board" : "own"}:${scope}` : "all";
}

/** Never refreshed by a ring: they do not follow tasks or messages, or (AI keywords) each reload costs a paid request. */
const QUIET = new Set(["avatar-url", "platform-flag", "admin-revenue", "worker-directory", "founding-member", "community-stats", "ai-suggestions"]);
/** A new chat message changes only conversations, unread counts and their alerts. */
const CHAT_RINGS = new Set<Ring>(["own:task_messages", "own:direct_messages", "own:personal"]);
const CHAT_LISTS = new Set(["notifications", "task-message-unread", "direct-unread", "direct-threads", "direct-thread"]);
/** A payout check changes only the member's own account state (AuthContext) and these lists. */
const PAYOUT_CHECK: Ring = "own:worker_check";
const PAYOUT_CHECK_LISTS = new Set(["notifications", "account-settings", "withdrawal-availability"]);
/** The shared open-task bell reaches everyone; these lists are the member's own and ring on their own bell instead. */
const OWN_LISTS = new Set([
  ...CHAT_LISTS, "account-settings", "client-tools", "client-activity", "dto-waitlist-entry", "favorite-workers", "founding-status", "login-sessions",
  "payment-method", "settings-withdrawals", "support-tickets", "track-record", "withdrawal-availability", "worker-rating-summary",
]);

/** Whether these rings can have changed the list with this query key. An unknown list always refreshes. */
export function ringsRefreshList(rings: Ring[], list: string): boolean {
  if (QUIET.has(list)) return false;
  return rings.some(ring => {
    if (CHAT_RINGS.has(ring)) return CHAT_LISTS.has(list);
    if (ring === PAYOUT_CHECK) return PAYOUT_CHECK_LISTS.has(list);
    return ring.startsWith("board:") ? !OWN_LISTS.has(list) : true;
  });
}

/** The member's own project work (tasks, submissions, interest, charges), as opposed to chats, payout checks or other people's posts. */
export const ringsTouchOwnWork = (rings: Ring[]) => rings.some(r => !r.startsWith("board:") && !CHAT_RINGS.has(r) && r !== PAYOUT_CHECK);
export const ringsTouchChat = (rings: Ring[]) => rings.some(r => r === "all" || CHAT_RINGS.has(r));
export const ringsTouchBoard = (rings: Ring[]) => rings.some(r => r === "all" || r.startsWith("board:"));
/** The member's own account, plan, payout state or team access. */
export const ringsTouchAccount = (rings: Ring[]) => rings.some(r => !r.startsWith("board:") && !CHAT_RINGS.has(r));
