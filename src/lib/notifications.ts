type Announceable = { id: string; created_at: string; read_at: string | null };

/** A notification that fires again keeps its id but gets a new time, so both identify one alert. */
export const notificationKey = (n: Announceable) => `${n.id}:${n.created_at}`;

/** Unread notifications that arrived since the last check. The first load (seen === null) announces nothing. */
export const freshNotifications = <T extends Announceable>(seen: ReadonlySet<string> | null, list: T[]): T[] =>
  seen === null ? [] : list.filter(n => !n.read_at && !seen.has(notificationKey(n)));
