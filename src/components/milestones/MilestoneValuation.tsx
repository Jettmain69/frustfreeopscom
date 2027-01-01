import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { money } from "@/lib/currency";
import { MILESTONE_STATUS_LABEL } from "@/lib/milestones";

type Valuation = { version: number; status: string; blueprint_hash: string; budget_cents: number; suggested_worker_cents: number; client_confirmed_at: string | null; worker_accepted_at: string | null; milestones: { sequence: number; title: string; status: string; allocation_cents: number; suggested_cents: number; revision_rounds_used: number; submissions: number }[] };

/** Dispute aid for staff: verified milestones valued at their allocation. A suggestion only — the decision and amounts stay with the reviewer. */
export function MilestoneValuation({ taskId }: { taskId: string }) {
  const { data } = useQuery({
    queryKey: ["milestone-valuation", taskId],
    queryFn: async () => { const { data, error } = await supabase.rpc("milestone_valuation", { _task_id: taskId }); if (error) throw error; return data as Valuation | null; },
  });
  if (!data) return null;
  return <section>
    <h3 className="font-semibold">Milestone plan (version {data.version})</h3>
    <p className="mt-1 text-xs text-muted-foreground">{data.status === "agreed" ? "Agreed by both parties" : data.status === "proposed" ? `Not fully confirmed · client ${data.client_confirmed_at ? "confirmed" : "pending"} · professional ${data.worker_accepted_at ? "confirmed" : "pending"}` : "No longer in effect"} · fingerprint <span className="break-all">{data.blueprint_hash.slice(0, 16)}…</span></p>
    <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[28rem] text-left text-sm">
      <thead className="text-xs uppercase text-muted-foreground"><tr><th className="py-1 pr-3 font-medium">Milestone</th><th className="py-1 pr-3 font-medium">Status</th><th className="py-1 pr-3 text-right font-medium">Allocation</th><th className="py-1 text-right font-medium">Suggested</th></tr></thead>
      <tbody>{data.milestones.map(m => <tr key={m.sequence} className="border-t border-border">
        <td className="py-2 pr-3 break-words">{m.sequence}. {m.title}</td>
        <td className="py-2 pr-3">{MILESTONE_STATUS_LABEL[m.status] ?? m.status}<span className="block text-xs text-muted-foreground">{m.submissions} submitted · {m.revision_rounds_used} revisions</span></td>
        <td className="py-2 pr-3 text-right tabular-nums">{money(m.allocation_cents / 100)}</td>
        <td className="py-2 text-right tabular-nums">{money(m.suggested_cents / 100)}</td>
      </tr>)}</tbody>
      <tfoot><tr className="border-t border-border font-semibold"><td className="py-2" colSpan={2}>Suggested professional share</td><td className="py-2 pr-3 text-right tabular-nums">{money(data.budget_cents / 100)}</td><td className="py-2 text-right tabular-nums">{money(data.suggested_worker_cents / 100)}</td></tr></tfoot>
    </table></div>
    <p className="mt-2 text-xs text-muted-foreground">Only verified milestones are counted. This is a starting point, not a payment: weigh submitted but unverified work, the evidence and who was responsible before you record a decision.</p>
  </section>;
}
