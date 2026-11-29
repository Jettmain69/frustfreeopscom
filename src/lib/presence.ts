export const ACTIVE_NOW_MINUTES = 5;

export function formatLastSeen(lastSeen: string | null | undefined, now = Date.now()): string {
  if (!lastSeen) return "Not active yet";
  const minutes = Math.max(0, Math.floor((now - new Date(lastSeen).getTime()) / 60000));
  if (minutes < ACTIVE_NOW_MINUTES) return "Active now";
  if (minutes < 60) return `Active ${minutes} min${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Active ${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return `Active ${days} day${days === 1 ? "" : "s"} ago`;
}

export const isOnline = (lastSeen: string | null | undefined, now = Date.now()) =>
  !!lastSeen && now - new Date(lastSeen).getTime() < ACTIVE_NOW_MINUTES * 60000;
