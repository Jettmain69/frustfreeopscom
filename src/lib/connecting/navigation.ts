import type { Connection } from "./geo";
import type { Project } from "../fixed-hiring";

export const sections = [
  { label: "Explore", to: "/connecting" },
  { label: "My Tasks", to: "/dashboard" },
  { label: "My Connections", to: "/connecting?view=my-connections" },
] as const;

export function currentSection(path: string, search: string) {
  if (path === "/dashboard") return "My Tasks";
  if (path !== "/connecting") return null;
  const view = new URLSearchParams(search).get("view");
  if (view === "my-connections") return "My Connections";
  return view === "history" ? "My Tasks" : "Explore";
}

export function latestRelationships(rows: Connection[], clients: Map<string, string>) {
  const people = new Map<string, Connection>();
  for (const row of rows) {
    if (row.kind !== "task") continue;
    const person = row.other_id ?? clients.get(row.task_id) ?? row.task_id;
    const previous = people.get(person);
    if (!previous || Date.parse(row.at) > Date.parse(previous.at)) people.set(person, row);
  }
  return Array.from(people.values()).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

export const agreementHref = (id: string) => "/dashboard?tab=activity&agreement=" + encodeURIComponent(id);
export const applicationHref = (id: string) => "/dashboard?application=" + encodeURIComponent(id);

export function taskShortcut(client: boolean, tasks: {id: string; title: string; status: string; revision_note?: string | null}[], projects: Record<string, Project>) {
  if (client) {
    const review = tasks.find(t => t.status === "submitted");
    if (review) return { text: review.title, action: "Review submission", to: "/dashboard?submission=" + review.id };
    for (const t of tasks) {
      const p = projects[t.id];
      if (t.status !== "open" || !p?.open || !p.owner) continue;
      const count = p.applicants.filter(a => a.status === "applied" || a.status === "shortlisted").length;
      if (count) return { text: `${count} applicant${count === 1 ? "" : "s"} for ${t.title}`, action: "Review applicants", to: "/dashboard?applicants=" + t.id };
    }
  } else {
    const revision = tasks.find(t => t.status === "locked" && t.revision_note);
    if (revision) return { text: "Revision requested · " + revision.title, action: "View feedback", to: "/dashboard?feedback=" + revision.id };
    for (const [id, p] of Object.entries(projects)) {
      if (p.open && !p.owner && p.url) return { text: "Shortlisted · " + p.title, action: "View application", to: applicationHref(id) };
    }
  }
  return null;
}

// Only the query is carried across, never a user-supplied redirect destination.
export function fromExplore(to: string, search: string) {
  const [path, query] = to.split("?");
  const params = new URLSearchParams(query);
  params.set("connectingSearch", search.slice(1));
  return path + "?" + params;
}

export function connectingReturn(params: URLSearchParams) {
  if (!params.has("connectingSearch")) return params.get("fromConnecting") === "1" ? "/connecting?view=history" : null;
  const search = new URLSearchParams(params.get("connectingSearch") ?? "").toString();
  return search ? "/connecting?" + search : "/connecting";
}
