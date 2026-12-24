import { HourlyWorkspace } from "./HourlyWorkspace";
import { FALLBACK_REFRESH_MS } from "@/lib/refresh";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CreditCard, Play, Timer } from "lucide-react";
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
    queryKey: ["task-timer", taskId], enabled: !!taskId, refetchInterval: FALLBACK_REFRESH_MS,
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

/** Workers may start a stopped timer, but only submission/assignment changes stop it. */
export function HourlyTimer({ taskId, canControl }: { taskId: string; canControl: boolean }) {
  return <HourlyWorkspace taskId={taskId} compact />;
}

/** What the client sees on submitted hourly work: reported hours beside the timer, the amount, and the payment state once approved. */
export function HourlyReview({ task }: { task: Tables<"tasks"> }) {
  return <HourlyWorkspace taskId={task.id} />;
}
