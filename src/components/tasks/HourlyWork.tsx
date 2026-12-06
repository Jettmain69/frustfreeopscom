import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CreditCard, Pause, Play, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { money } from "@/lib/currency";
import { startHourlyCharge } from "@/lib/checkout";
import { marketplaceFee } from "@/lib/wallet";
import { formatDuration, formatHours, hourlyAmount, secondsToHours, trackedSeconds, type TimeEntry } from "@/lib/hourly";
import type { Tables } from "@/integrations/supabase/types";

/** The worker's timer entries for one hourly task, readable by both sides. */
export function useTaskTimer(taskId: string | null | undefined) {
  return useQuery({
    queryKey: ["task-timer", taskId], enabled: !!taskId, refetchInterval: 20_000,
    queryFn: async () => { const { data, error } = await supabase.from("task_time_entries").select("started_at, ended_at").eq("task_id", taskId!).order("started_at"); if (error) throw error; return (data ?? []) as TimeEntry[]; },
  });
}

/** Ticks every second while an entry is running, so the total counts up live. */
export function useTrackedSeconds(entries: TimeEntry[] | undefined) {
  const running = !!entries?.some(e => !e.ended_at);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!running) return; const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, [running]);
  return { seconds: trackedSeconds(entries ?? [], running ? now : Date.now()), running };
}

/** Start/stop timer for the assigned worker; the client sees the same total without the button. */
export function HourlyTimer({ taskId, canControl }: { taskId: string; canControl: boolean }) {
  const queryClient = useQueryClient();
  const timer = useTaskTimer(taskId);
  const { seconds, running } = useTrackedSeconds(timer.data);
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    setBusy(true);
    const { error } = await supabase.rpc("set_task_timer", { _task_id: taskId, _running: !running });
    setBusy(false);
    if (error) toast({ title: "Timer could not be changed", description: error.message, variant: "destructive" });
    await queryClient.invalidateQueries({ queryKey: ["task-timer", taskId] });
  };
  return <div className="flex flex-wrap items-center gap-3 rounded-md border border-border p-3" role="group" aria-label="Work timer">
    <span className="inline-flex items-center gap-1.5 font-mono text-sm tabular-nums" aria-live="off"><Timer className="h-4 w-4 text-primary" aria-hidden="true" />{formatDuration(seconds)}</span>
    <span className="text-xs text-muted-foreground">{running ? "Timer running" : "Time worked"} · {formatHours(secondsToHours(seconds))}</span>
    {canControl && <Button size="sm" variant={running ? "outline" : "default"} disabled={busy || timer.isLoading} onClick={() => void toggle()}>{running ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}{running ? "Stop timer" : "Start timer"}</Button>}
  </div>;
}

/** What the client sees on submitted hourly work: reported hours beside the timer, the amount, and the payment state once approved. */
export function HourlyReview({ task }: { task: Tables<"tasks"> }) {
  const timer = useTaskTimer(task.id);
  const [busy, setBusy] = useState(false);
  const rate = Number(task.hourly_rate ?? 0), hours = Number(task.hours_worked ?? 0);
  const amount = hourlyAmount(rate, hours), fee = marketplaceFee(amount);
  const pay = async () => {
    setBusy(true);
    try { const result = await startHourlyCharge(task.id); if (result.url) { window.location.assign(result.url); return; } toast({ title: "Payment started", description: "Your card is being charged. The task completes once the payment is confirmed." }); }
    catch (e) { toast({ title: "Payment unavailable", description: e instanceof Error ? e.message : "Try again later.", variant: "destructive" }); }
    setBusy(false);
  };
  return <div className="space-y-2 rounded-md border border-border p-3 text-sm">
    <p><span className="font-semibold">{formatHours(hours)} reported</span> at {money(rate)}/hr · timer shows {formatHours(secondsToHours(trackedSeconds(timer.data ?? [])))} · maximum {formatHours(Number(task.max_hours ?? 0))}</p>
    <p className="tabular-nums">Charge for these hours: <span className="font-semibold">{money(amount + fee)}</span> ({money(amount)} work plus {money(fee)} service fee)</p>
    {task.hours_approved_at && (task.hourly_charge_status === "processing"
      ? <p role="status" className="text-muted-foreground">Hours approved. Your card is being charged; the task completes once the payment is confirmed.</p>
      : <div className="flex flex-wrap items-center gap-3"><p className="text-muted-foreground">{task.hourly_charge_status === "failed" ? "Hours approved, but your saved card could not be charged." : "Hours approved. Payment is still due."}</p><Button size="sm" disabled={busy} onClick={() => void pay()}><CreditCard aria-hidden="true" />{busy ? "Opening…" : "Pay now"}</Button></div>)}
  </div>;
}
