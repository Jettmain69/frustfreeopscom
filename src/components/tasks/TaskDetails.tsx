import { useQuery } from "@tanstack/react-query";
import { CalendarDays, LoaderCircle, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { ClientProfileButton } from "@/components/app/ClientProfileButton";
import { money } from "@/lib/currency";
import { workerCanDispute } from "@/lib/disputes";
import { DisputeEvidenceLinks } from "./DisputeEvidenceLinks";
import { TaskStatusBadge } from "./TaskStatusBadge";
import { WorkerDisputeButton } from "./WorkerDisputeButton";
import { TaskTimeline } from "./TaskTimeline";
import { HourlyTimer } from "./HourlyWork";
import { hourlyLabel, isHourly } from "@/lib/hourly";
import { ClientPresence } from "@/components/app/ClientPresence";

/** The full task brief, readable by both sides for as long as they are on the task; workers also reach the client's profile and "Raise a Dispute" here. */
export function TaskDetails({ taskId, userId, onChanged }: { taskId: string; userId: string; onChanged?: () => void }) {
  const { data: task, isLoading, error } = useQuery({
    queryKey: ["task-details", taskId],
    queryFn: async () => { const { data, error } = await supabase.from("tasks").select("id, title, description, category, price, approved_price, deadline, created_at, tags, status, client_id, locked_by, dispute_reason, pricing_type, hourly_rate, max_hours, hours_worked, hours_approved_at").eq("id", taskId).maybeSingle(); if (error) throw error; return data; },
  });
  if (isLoading) return <LoaderCircle className="h-5 w-5 animate-spin text-primary" aria-label="Loading task details" />;
  if (error || !task) return <p role="alert" className="text-sm text-muted-foreground">The details of this task are no longer available to you.</p>;
  const isWorker = userId === task.locked_by;
  return <section className="min-w-0 space-y-4" aria-label="Task details">
    <div className="flex flex-wrap items-center gap-2"><TaskStatusBadge status={task.status} /><Badge variant="outline">{task.category}</Badge><span className="font-semibold tabular-nums">{isHourly(task) && !task.hours_approved_at ? hourlyLabel(task) : money(task.approved_price ?? task.price)}</span></div>
    {isHourly(task) && <><p className="text-xs text-muted-foreground">Hourly task: no payment up front. The client approves the reported hours and is charged for them at the end.{task.hours_worked != null ? ` Hours reported: ${task.hours_worked}.` : ""}</p>{task.locked_by && <HourlyTimer taskId={task.id} canControl={isWorker && task.status === "locked"} />}</>}
    <p className="flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />{task.deadline ? `Deadline ${new Date(task.deadline).toLocaleString()}` : "No deadline"} · Posted {new Date(task.created_at).toLocaleDateString()}</p>
    <div><h3 className="text-sm font-semibold">Description</h3><p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">{task.description}</p></div>
    {task.tags.length > 0 && <div className="flex flex-wrap gap-2">{task.tags.map(tag => <Badge key={tag} variant="outline">{tag}</Badge>)}</div>}
    {isWorker && <ClientPresence taskId={task.id} />}
    <div className="border-t border-border pt-4"><TaskTimeline taskId={task.id} /></div>
    {task.status === "disputed" && task.dispute_reason && <div className="border-l-2 border-destructive pl-3"><h3 className="text-sm font-semibold">Dispute reason</h3><p className="mt-1 whitespace-pre-wrap break-words text-sm">{task.dispute_reason}</p></div>}
    {task.status === "disputed" && (isWorker || userId === task.client_id) && <DisputeEvidenceLinks taskId={task.id} canAdd />}
    {userId === task.client_id && task.locked_by && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
      <div><h3 className="text-sm font-semibold">Professional</h3><p className="mt-1 text-xs text-muted-foreground">The professional on this task.</p></div>
      <Button size="sm" variant="outline" asChild><Link to={`/workers/${task.locked_by}`}><UserRound aria-hidden="true" />View professional profile</Link></Button>
    </div>}
    {isWorker && <div className="flex flex-wrap gap-2 border-t border-border pt-4">
      <ClientProfileButton clientId={task.client_id} taskId={task.id} />
      {workerCanDispute(task.status) && <WorkerDisputeButton taskId={task.id} taskTitle={task.title} onDone={onChanged} />}
    </div>}
  </section>;
}
