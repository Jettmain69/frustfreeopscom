type Announceable = { id: string; created_at: string; read_at: string | null };

/** A notification that fires again keeps its id but gets a new time, so both identify one alert. */
export const notificationKey = (n: Announceable) => `${n.id}:${n.created_at}`;

/** Unread notifications that arrived since the last check. The first load (seen === null) announces nothing. */
export const freshNotifications = <T extends Announceable>(seen: ReadonlySet<string> | null, list: T[]): T[] =>
  seen === null ? [] : list.filter(n => !n.read_at && !seen.has(notificationKey(n)));

/** Popup headline for each kind of task notification; the task title goes into the text below it. */
const HEADLINES: Record<string, string> = {
  direct_selected: "Your request was accepted", premium_selected: "You were selected for a task", worker_assigned: "Your task was accepted",
  worker_interested: "A professional is interested", worker_declined: "Request declined", not_a_fit: "Request declined", work_started: "Work has started",
  work_submitted: "Work submitted for review", work_rejected: "Work rejected", revision_requested: "Revision requested", auto_approved: "Work approved automatically",
  dispute_opened: "Dispute raised", milestone_submitted: "Phase completed", milestone_reviewed: "Phase reviewed", phase_due: "Phase due reminder",
  deadline_half: "Deadline reminder", deadline_24h: "Deadline reminder", deadline_2h: "Deadline reminder", new_message: "New message", task_cancelled: "Task cancelled",
};
export const notificationHeadline = (kind: string | null | undefined, title: string) => (kind && HEADLINES[kind]) || title;

/** Keys already announced on this device, so a popup missed while away shows once on the next visit and never twice. */
export const ANNOUNCED_LIMIT = 300;
export const rememberAnnounced = (stored: string[], keys: string[]): string[] => [...new Set([...stored, ...keys])].slice(-ANNOUNCED_LIMIT);
/** Unread notifications not yet announced on this device (used when the app opens). */
export const unannounced = <T extends Announceable>(stored: readonly string[], list: T[]): T[] => { const known = new Set(stored); return list.filter(n => !n.read_at && !known.has(notificationKey(n))); };
