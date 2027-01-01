import { HourlyWorkspace } from "./HourlyWorkspace";
import { useSearchParams } from "react-router-dom";
import { clientTaskGroup } from "@/lib/tasks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useNotifications } from "@/hooks/use-notifications";
import { revisionNeedsMe, revisionTabVisible } from "@/lib/revisions";
import { useBlueprint } from "@/hooks/use-blueprint";
import { milestoneEligible, stageProgress } from "@/lib/milestones";
import { Progress } from "@/components/ui/progress";
import { MilestoneProgress } from "@/components/milestones/MilestoneProgress";
import { RevisionRounds, useRevisionRounds } from "./RevisionRounds";
import { TaskAftercare } from "./TaskAftercare";
import { TaskChat } from "./TaskChat";
import { TaskRecordings } from "./TaskRecordings";
import { TaskReopen, useReopenRequests } from "./TaskReopen";
import { reopenNeedsMe, reopenTabVisible } from "@/lib/reopen";
import { TaskDetails } from "./TaskDetails";
import { WorkerProfileSummary } from "@/components/app/WorkerProfileSummary";
import { hourlyProjectProgress, isHourly } from "@/lib/hourly";
import { Checkbox } from "@/components/ui/checkbox";
import { TaskMessageBadge } from './TaskMessageBadge';

type WorkspaceTask = { id: string; status: string; client_id: string; locked_by: string | null; pricing_type?: string | null };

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

/** A task's conversation, timeline and brief (?panel=details) and Progress (?panel=progress), plus a separate Revision Round tab once the work has been approved. hideMessages leaves the conversation out (opened from the Timeline button). */
export function TaskWorkspaceTabs({ task, userId, onChanged, hideMessages = false, workers }: { task: WorkspaceTask; userId: string; onChanged?: () => void; hideMessages?: boolean; /** Client only: the assigned worker, or every worker who sent interest, whose profile is shown above the sections. */ workers?: string[] }) {
  const [params, setParams] = useSearchParams();
  const rounds = useRevisionRounds(task.id);
  const isClient = userId === task.client_id;
  const canSend = task.locked_by !== null && ["locked", "submitted", "approved", "disputed", "resolved"].includes(task.status) && (isClient || userId === task.locked_by);
  const messages = <div className="space-y-4">
    <WorkStartedNotice taskId={task.id} />
    <TaskAftercare taskId={task.id} userId={userId} onChanged={onChanged} />
    <TaskChat taskId={task.id} canSend={canSend} canAttach={canSend} />
  </div>;
  const showRevision = revisionTabVisible(task.status, rounds.data?.length ?? 0);
  // Milestones are an add-on: the tab appears only when the task has a plan, or can still get one.
  const plan = useBlueprint(task.id);
  const hourly = isHourly(task);
  const hourlyProgress = hourlyProjectProgress(task.status);
  const showMilestones = !hourly && (Boolean(plan.data?.blueprint) || (task.status === "locked" && plan.data?.price != null && milestoneEligible(plan.data.price)));
  const started = task.locked_by !== null && ["locked", "submitted", "approved", "disputed", "resolved"].includes(task.status);
  // A client opening "Review worker" before a worker is on the task still sees every section, each saying when it opens.
  const awaitingWorker = isClient && !started && !hideMessages;
  // A post that closed without a worker (expired, taken down, cancelled) keeps the same sections, worded for the past.
  const neverStarted = awaitingWorker && clientTaskGroup(task.status) !== "ongoing";
  const waitNote = (text: string) => <p className="rounded-md border border-border p-4 text-sm text-muted-foreground">{text}</p>;
  const showRecordings = (started && (isClient || userId === task.locked_by)) || awaitingWorker;
  const reopen = useReopenRequests(task.id);
  const showReopen = reopenTabVisible(task.status, isClient, reopen.data?.length ?? 0);
  // Progress is always available once work has started; with a phase plan it is the checklist, otherwise the task's stage.
  const showProgress = showMilestones || started || awaitingWorker;
  const requested = params.get("panel");
  const panel = requested === "milestones" ? "progress" : requested;
  const tab = (panel === "hours" && hourly) || panel === "details" || (panel === "revision" && showRevision) || (panel === "progress" && showProgress) || (panel === "recordings" && showRecordings) || (panel === "reopen" && showReopen) ? panel : hideMessages ? "details" : "messages";
  const setTab = (value: string) => setParams(prev => { const next = new URLSearchParams(prev); if (value === "messages" && !next.has("task")) next.delete("panel"); else next.set("panel", value); return next; }, { replace: true });
  return <>
  {isClient && workers && workers.length > 0 && <div className="mb-4 space-y-3">{workers.map(id => <WorkerProfileSummary key={id} workerId={id} label={task.locked_by === id ? "Your professional" : "Interested professional"} />)}</div>}
  <Tabs value={tab} onValueChange={setTab}>
    <TabsList className="h-auto flex-wrap justify-start">
      {!hideMessages && <TabsTrigger value="messages">{isClient ? "Chat with professional" : "Messages"}<TaskMessageBadge taskId={task.id} /></TabsTrigger>}
      {hourly && <TabsTrigger value="hours">Hours and payment</TabsTrigger>}
      <TabsTrigger value="details">{isClient && clientTaskGroup(task.status) === "completed" ? "Task details" : "Timeline"}</TabsTrigger>
      {showProgress && <TabsTrigger value="progress">Progress</TabsTrigger>}
      {showRevision && <TabsTrigger value="revision">Revision Round{revisionNeedsMe(rounds.data ?? [], isClient) && <Badge className="ml-2">Action needed</Badge>}</TabsTrigger>}
      {showRecordings && <TabsTrigger value="recordings">Recordings</TabsTrigger>}
      {showReopen && <TabsTrigger value="reopen">More updates{reopenNeedsMe(reopen.data?.[0], userId) && <Badge className="ml-2">Action needed</Badge>}</TabsTrigger>}
    </TabsList>
    {!hideMessages && <TabsContent value="messages" className="mt-4">{awaitingWorker ? waitNote(neverStarted ? "No professional took this task, so there is no chat." : "No professional is on this task yet. The chat opens here as soon as you accept a professional.") : messages}</TabsContent>}
    {hourly && <TabsContent value="hours" className="mt-4"><HourlyWorkspace taskId={task.id} onChanged={onChanged} /></TabsContent>}
    <TabsContent value="details" className="mt-4"><TaskDetails taskId={task.id} userId={userId} onChanged={onChanged} /></TabsContent>
    {showProgress && <TabsContent value="progress" className="mt-4">{showMilestones
      ? <MilestoneProgress taskId={task.id} taskStatus={task.status} userId={userId} clientId={task.client_id} />
      : awaitingWorker ? waitNote(neverStarted ? "No professional started this task, so there is no progress to show." : "Progress and milestones show here once a professional starts on this task.")
      : hourly ? <div className="space-y-3 rounded-md border border-border p-4" aria-label="Task progress">
          <div className="flex items-center justify-between gap-3 text-sm"><p className="font-semibold">Progress</p><p className="tabular-nums text-muted-foreground">{hourlyProgress.done} of 1 milestone complete · {hourlyProgress.percent}%</p></div>
          <Progress value={hourlyProgress.percent} aria-label={`${hourlyProgress.percent}% complete`} />
          <div className="flex items-center gap-3 text-sm"><Checkbox checked={hourlyProgress.done === 1} disabled aria-label="Project delivery milestone" /><p className="font-medium">Milestone 1: Complete the project</p></div>
          <p className="text-xs text-muted-foreground">{hourlyProgress.reviewNeeded ? "The project has been submitted and is waiting for the client's review. Hours approval and payment remain separate." : task.status === "approved" || task.status === "resolved" ? "This project is complete." : task.status === "disputed" ? "This project is in dispute and with our team." : "This single milestone covers the whole project and completes when the professional submits the final work. Progress is not based on hours worked."}</p>
        </div>
      : <div className="space-y-2 rounded-md border border-border p-4" aria-label="Task progress">
          <div className="flex items-center justify-between gap-3 text-sm"><p className="font-semibold">Progress</p><p className="tabular-nums text-muted-foreground">{stageProgress(task.status)}%</p></div>
          <Progress value={stageProgress(task.status)} aria-label={`${stageProgress(task.status)}% complete`} />
          <p className="text-xs text-muted-foreground">{task.status === "locked" ? "The professional is working on this task." : task.status === "submitted" ? "The work is submitted and waiting for the client's review." : task.status === "disputed" ? "This task is in dispute and with our team." : "This task is complete."}</p>
        </div>}</TabsContent>}
    {showRevision && <TabsContent value="revision" className="mt-4"><RevisionRounds taskId={task.id} taskStatus={task.status} isClient={isClient} onChanged={onChanged} /></TabsContent>}
    {showRecordings && <TabsContent value="recordings" className="mt-4">{awaitingWorker ? waitNote(neverStarted ? "No professional was on this task, so there are no recordings." : "Recordings can be uploaded here once a professional is on this task.") : <TaskRecordings taskId={task.id} />}</TabsContent>}
    {showReopen && <TabsContent value="reopen" className="mt-4"><TaskReopen taskId={task.id} taskStatus={task.status} userId={userId} isClient={isClient} /></TabsContent>}
  </Tabs>
  </>;
}
