import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { ShareRow } from "@/components/connecting/ShareRow";
import { publicTaskPath } from "@/lib/intent";

/**
 * The client's own switch for one open task's public preview, with share links while it is on.
 * The server decides: only the task's client can change it, and a task that is no longer open is never shown.
 */
export function TaskPublicToggle({ taskId, title, compact }: { taskId: string; title: string; compact?: boolean }) {
  const queryClient = useQueryClient(), key = ["task-public-listing", taskId];
  const [busy, setBusy] = useState(false);
  const { data } = useQuery({ queryKey: key, queryFn: async () => { const { data: row, error } = await supabase.rpc("task_public_listing", { _task_id: taskId }); if (error) throw error; return row as unknown as { listed: boolean; public_id: string | null }; } });
  const change = async (listed: boolean) => {
    setBusy(true);
    const { error } = await supabase.rpc("set_task_public_listing", { _task_id: taskId, _listed: listed });
    setBusy(false);
    if (error) { toast({ variant: "destructive", title: "Public preview not changed", description: error.message }); return; }
    toast({ title: listed ? "Public preview is on" : "Public preview is off" });
    await queryClient.invalidateQueries({ queryKey: key });
    void queryClient.invalidateQueries({ queryKey: ["public-explore"] });
  };
  if (!data) return null;
  const id = `public-preview-${taskId}`;
  return (
    <div className={compact ? "space-y-2 text-sm" : "space-y-3 rounded-lg border border-white/10 p-3 text-sm"}>
      <div className="flex items-start justify-between gap-4">
        <label htmlFor={id} className="min-w-0"><span className="font-medium">Public preview</span><span className="block text-xs text-muted-foreground">Visitors see the title, category, budget, deadline, your country and a short description with contact details removed. Never your name.</span></label>
        <Switch id={id} checked={data.listed} disabled={busy} onCheckedChange={v => void change(v)} />
      </div>
      {data.listed && data.public_id && <ShareRow path={publicTaskPath(data.public_id)} title={title} />}
    </div>
  );
}
