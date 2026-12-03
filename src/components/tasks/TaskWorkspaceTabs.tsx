import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useNotifications } from "@/hooks/use-notifications";
import { revisionNeedsMe, revisionTabVisible } from "@/lib/revisions";
import { RevisionRounds, useRevisionRounds } from "./RevisionRounds";
import { TaskAftercare } from "./TaskAftercare";
import { TaskChat } from "./TaskChat";
import { TaskDetails } from "./TaskDetails";

type WorkspaceTask = { id: string; status: string; client_id: string; locked_by: string | null };

/** Shown once to each side when the task locks: it disappears for good after "Got it" (the notification is marked read). */
function WorkStartedNotice({ taskId }: { taskId: string }) {
  const { notifications, markRead } = useNotifications();
  const notice = notifications.find(n => n.task_id === taskId && n.kind === "work_started" && !n.read_at);
  if (!notice) return null;
  return <div role="status" className="rounded-md border border-primary/40 bg-primary/10 p-3 text-sm">
    <p>{notice.body}</p>
    <Button size="sm" variant="outline" className="mt-2" onClick={() => void markRead(notice.id)}>Got it</Button>
  </div>;
}

/** A task's conversation and full brief (?panel=details), plus a separate Revision Round tab once the work has been approved. */
export function TaskWorkspaceTabs({ task, userId, onChanged }: { task: WorkspaceTask; userId: string; onChanged?: () => void }) {
  const [params, setParams] = useSearchParams();
  const rounds = useRevisionRounds(task.id);
  const isClient = userId === task.client_id;
  const canSend = task.locked_by !== null && ["locked", "submitted", "approved", "disputed", "resolved"].includes(task.status) && (isClient || userId === task.locked_by);
  // Leaving the task forgets which tab was open.
  useEffect(() => () => setParams(prev => { if (!prev.has("panel")) return prev; const next = new URLSearchParams(prev); next.delete("panel"); return next; }, { replace: true }), [setParams]);

  const messages = <div className="space-y-4">
    <WorkStartedNotice taskId={task.id} />
    <TaskAftercare taskId={task.id} userId={userId} onChanged={onChanged} />
    <TaskChat taskId={task.id} canSend={canSend} />
  </div>;
  const showRevision = revisionTabVisible(task.status, rounds.data?.length ?? 0);
  const panel = params.get("panel");
  const tab = panel === "details" || (panel === "revision" && showRevision) ? panel : "messages";
  const setTab = (value: string) => setParams(prev => { const next = new URLSearchParams(prev); if (value === "messages") next.delete("panel"); else next.set("panel", value); return next; }, { replace: true });
  return <Tabs value={tab} onValueChange={setTab}>
    <TabsList>
      <TabsTrigger value="messages">Messages</TabsTrigger>
      <TabsTrigger value="details">Task details</TabsTrigger>
      {showRevision && <TabsTrigger value="revision">Revision Round{revisionNeedsMe(rounds.data ?? [], isClient) && <Badge className="ml-2">Action needed</Badge>}</TabsTrigger>}
    </TabsList>
    <TabsContent value="messages" className="mt-4">{messages}</TabsContent>
    <TabsContent value="details" className="mt-4"><TaskDetails taskId={task.id} userId={userId} onChanged={onChanged} /></TabsContent>
    {showRevision && <TabsContent value="revision" className="mt-4"><RevisionRounds taskId={task.id} taskStatus={task.status} isClient={isClient} onChanged={onChanged} /></TabsContent>}
  </Tabs>;
}
