import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export async function requestWhopRefund(taskId: string): Promise<{ status: string; amount: number }> {
  const { data, error } = await supabase.functions.invoke("refund-task", { body: { task_id: taskId } });
  if (error) {
    const details = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null;
    throw new Error(details?.error ?? "The refund could not be processed. Please retry.");
  }
  return data;
}