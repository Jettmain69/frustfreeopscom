import { FALLBACK_REFRESH_MS } from "@/lib/refresh";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type GenerateResult = { status: "generated" | "in_progress" | "needs_clarification" | "infeasible" | "failed" | "not_eligible"; reasons?: string[]; confidence?: number | null };

export const blueprintKey = (taskId: string) => ["blueprint", taskId];

/** The task's current milestone plan (proposed or agreed) with its milestones, submissions and reviews. Read-only: writes go through RPCs. */
export function useBlueprint(taskId: string, poll = false) {
  return useQuery({
    queryKey: blueprintKey(taskId),
    refetchInterval: poll ? 5_000 : FALLBACK_REFRESH_MS,
    queryFn: async () => {
      const [{ data: blueprint, error }, { data: task }] = await Promise.all([
        supabase.from("project_blueprints").select("*").eq("task_id", taskId).in("status", ["proposed", "agreed"]).maybeSingle(),
        supabase.from("tasks").select("price, status, pricing_type").eq("id", taskId).maybeSingle(),
      ]);
      if (error) throw error;
      if (!blueprint) return { blueprint: null, milestones: [], submissions: [], reviews: [], price: task && task.pricing_type !== "hourly" ? Number(task.price) : null };
      const [milestones, submissions, reviews] = await Promise.all([
        supabase.from("blueprint_milestones").select("*").eq("blueprint_id", blueprint.id).order("sequence"),
        supabase.from("milestone_submissions").select("*").eq("task_id", taskId).order("version"),
        supabase.from("milestone_reviews").select("*").eq("task_id", taskId).order("created_at"),
      ]);
      if (milestones.error) throw milestones.error;
      return { blueprint, milestones: milestones.data ?? [], submissions: submissions.data ?? [], reviews: reviews.data ?? [], price: task && task.pricing_type !== "hourly" ? Number(task.price) : null };
    },
  });
}

/** Asks the backend to prepare the plan. It is safe to call twice: an existing plan is returned as is. */
export function useGenerateBlueprint(taskId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<GenerateResult> => {
      const { data, error } = await supabase.functions.invoke("generate-blueprint", { body: { task_id: taskId, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone } });
      if (error || !data?.status) return { status: "failed", reasons: ["The plan could not be prepared right now. You can continue without it and try again later."] };
      return data as GenerateResult;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: blueprintKey(taskId) }),
  });
}

export const postPlanKey = (postId: string) => ["post-plan", postId];

/** The unpaid task post with the milestone plan prepared for it. Only its own client can read it. */
export function usePostPlan(postId: string, poll = false) {
  return useQuery({
    queryKey: postPlanKey(postId),
    refetchInterval: poll ? 4_000 : false,
    queryFn: async () => {
      const { data, error } = await supabase.from("pending_task_posts").select("id, title, price, platform_fee, status, blueprint, blueprint_status, blueprint_reasons").eq("id", postId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

/** Prepares the plan for an unpaid post. Safe to call twice: a saved plan or a recorded answer is returned as is. */
export function useGeneratePostPlan(postId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<GenerateResult> => {
      const { data, error } = await supabase.functions.invoke("generate-blueprint", { body: { post_id: postId, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone } });
      if (error || !data?.status) return { status: "failed", reasons: ["The plan could not be prepared right now. Please try again."] };
      return data as GenerateResult;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: postPlanKey(postId) }),
  });
}

/** The milestone plan of an open task, readable by any signed-in member before applying. Null when the task has none. */
export function useTaskPublicPlan(taskId: string) {
  return useQuery({
    queryKey: ["task-public-plan", taskId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("task_public_plan", { _task_id: taskId });
      if (error) throw error;
      return data as unknown as import("@/lib/milestones").PlanOutline | null;
    },
  });
}

export type PhaseDot = { task_id: string; sequence: number; title: string; status: string };
/** Phases of the current plan of each listed task, grouped by task, for the progress line on task cards. Refreshed by the live doorbell. */
export function usePhaseOverview(taskIds: string[]) {
  const ids = [...taskIds].sort();
  return useQuery({
    queryKey: ["phase-overview", ids],
    enabled: ids.length > 0,
    refetchInterval: FALLBACK_REFRESH_MS,
    queryFn: async () => {
      // One server-checked read: it also covers an open task the worker asked for, whose plan has no worker yet.
      const { data, error } = await supabase.rpc("task_phase_overview", { _task_ids: ids });
      if (error) throw error;
      const byTask: Record<string, PhaseDot[]> = {};
      for (const row of data ?? []) (byTask[row.task_id] ??= []).push({ task_id: row.task_id, sequence: row.sequence, title: row.title, status: row.status });
      return byTask;
    },
  });
}
