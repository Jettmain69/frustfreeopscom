/** Helpers for the Home explorer feed. */

type Suggestable = { category: string; tags?: string[] | null };

/** Keywords to offer under the search box: the tags and categories used by open tasks, most used first. */
export const searchSuggestions = (tasks: Suggestable[], query = "", limit = 8): string[] => {
  const counts = new Map<string, { label: string; count: number }>();
  for (const task of tasks) for (const raw of [...(task.tags ?? []), task.category]) {
    const label = raw?.trim();
    if (!label) continue;
    const key = label.toLowerCase();
    const entry = counts.get(key);
    if (entry) entry.count += 1; else counts.set(key, { label, count: 1 });
  }
  const term = query.trim().toLowerCase();
  return [...counts.entries()]
    .filter(([key]) => !term || (key.includes(term) && key !== term))
    .sort((a, b) => b[1].count - a[1].count || a[1].label.localeCompare(b[1].label))
    .slice(0, limit)
    .map(([, entry]) => entry.label);
};

/** "Posted 2 hours ago"; older than 30 days shows the date. */
export const postedAgo = (createdAt: string, now: number = Date.now()): string => {
  const minutes = Math.floor((now - new Date(createdAt).getTime()) / 60_000);
  const unit = (n: number, word: string) => `Posted ${n} ${word}${n === 1 ? "" : "s"} ago`;
  if (minutes < 1) return "Posted just now";
  if (minutes < 60) return unit(minutes, "minute");
  if (minutes < 60 * 24) return unit(Math.floor(minutes / 60), "hour");
  if (minutes < 60 * 24 * 30) return unit(Math.floor(minutes / (60 * 24)), "day");
  return `Posted on ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(createdAt))}`;
};

export const ROADMAP = [
  { key: "high-value", audience: "worker", title: "High-Value Projects", body: "Projects of $400 and above, starting with a call to agree the budget." },
  { key: "managed-hiring", audience: "client", title: "Managed Hiring", body: "We find and manage the right people for your larger projects." },
] as const;

/** Coming Soon items: High-Value Projects only for workers, Managed Hiring only for clients. */
export const roadmapFor = (role: "client" | "worker" | null | undefined, highValueEnabled: boolean) =>
  ROADMAP.filter(item => item.audience === role && (item.key !== "high-value" || !highValueEnabled));
