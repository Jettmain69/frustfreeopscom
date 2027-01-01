import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";

type Entry = { at: string; kind: string; note: string | null };
type Timeline = { revision_count: number; submission_count: number; entries: Entry[] };

const LABELS: Record<string, string> = {
  posted: "Task posted", assigned: "Professional assigned", submitted: "Work submitted", revision: "Client requested a revision",
  rejected: "Client rejected the work", revision_round: "Revision round started after approval", approved: "Client approved the work",
  auto_approved: "Approved automatically (no review within 24 hours)", disputed: "Dispute raised", resolved: "Dispute resolved", cancelled: "Task cancelled",
};
const stamp = (iso: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

/** How many revisions a task has had and its full history (task_timeline); the client, the worker and staff all see the same. */
export function TaskTimeline({ taskId }: { taskId: string }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["task-timeline", taskId],
    queryFn: async () => { const { data, error } = await supabase.rpc("task_timeline", { _task_id: taskId }); if (error) throw error; return data as unknown as Timeline; },
  });
  if (isLoading) return <p role="status" className="text-sm text-muted-foreground">Loading timeline…</p>;
  if (error || !data) return <p role="alert" className="text-sm text-muted-foreground">The timeline could not be loaded.</p>;
  const revisions = data.entries.filter(e => ["revision", "rejected", "revision_round"].includes(e.kind));
  return <section className="space-y-3" aria-label="Task timeline">
    <div className="flex flex-wrap items-center gap-2">
      <h3 className="text-sm font-semibold">Timeline</h3>
      <Badge variant="outline">{data.revision_count} {data.revision_count === 1 ? "revision" : "revisions"}</Badge>
      <Badge variant="outline">{data.submission_count} {data.submission_count === 1 ? "submission" : "submissions"}</Badge>
    </div>
    <ol className="space-y-3 border-l-2 border-border pl-4 text-sm">
      {data.entries.map((e, i) => {
        const revisionNumber = revisions.indexOf(e) + 1;
        return <li key={`${e.at}-${e.kind}-${i}`}>
          <p className="font-medium">{LABELS[e.kind] ?? e.kind}{revisionNumber > 0 && <span className="text-muted-foreground"> · revision {revisionNumber} of {revisions.length}</span>}</p>
          <time className="text-xs text-muted-foreground" dateTime={e.at}>{stamp(e.at)}</time>
          {e.note && <p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">{e.note}</p>}
        </li>;
      })}
    </ol>
  </section>;
}
