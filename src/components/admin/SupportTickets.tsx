import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, Paperclip } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { SUPPORT_STATUSES, supportCategoryLabel, supportStatusLabel } from "@/lib/support";
import { openSupportAttachment } from "@/pages/Support";

type Reply = { id: string; author_name: string; body: string; created_at: string };
type Ticket = { id: string; ticket_code: string; subject: string; category: string; description: string; attachment_path: string | null; status: string; created_at: string; user_name: string | null; user_email: string | null; replies: Reply[] };

/** `readOnly` (team roles without the support capability) shows tickets and replies without the reply box or status control. */
export function SupportTickets({ readOnly }: { readOnly?: boolean } = {}) {
  const qc = useQueryClient();
  const [filter, setFilter] = useState("all");
  const [drafts, setDrafts] = useState<Record<string, { status?: string; reply?: string }>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-support-tickets", filter],
    queryFn: async () => { const { data, error } = await supabase.rpc("admin_support_tickets", { _status: filter === "all" ? undefined : filter }); if (error) throw error; return data as unknown as Ticket[]; },
  });
  const save = async (t: Ticket) => {
    const draft = drafts[t.id] ?? {};
    setBusy(t.id);
    const { error } = await supabase.rpc("admin_update_support_ticket", { _ticket_id: t.id, _status: draft.status ?? t.status, _reply: draft.reply?.trim() || undefined });
    setBusy(null);
    if (error) { toast({ variant: "destructive", title: "The ticket could not be updated", description: error.message }); return; }
    toast({ title: "Ticket updated", description: draft.reply?.trim() ? "Your reply is now visible to the member." : undefined });
    setDrafts(({ [t.id]: _done, ...rest }) => rest);
    void qc.invalidateQueries({ queryKey: ["admin-support-tickets"] });
  };
  return <section className="pt-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><h2 className="text-xl font-semibold">Support tickets ({data?.length ?? 0})</h2>
      <div className="w-44 space-y-1"><Label htmlFor="support-filter">Show</Label><Select value={filter} onValueChange={setFilter}><SelectTrigger id="support-filter" aria-label="Filter tickets by status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All tickets</SelectItem>{SUPPORT_STATUSES.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent></Select></div></div>
    {isLoading ? <LoaderCircle className="mt-6 h-6 w-6 animate-spin text-primary" aria-label="Loading support tickets" />
      : error ? <p role="alert" className="mt-6 text-sm text-destructive">Support tickets could not be loaded.</p>
      : !data?.length ? <p className="mt-4 text-sm text-muted-foreground">No support tickets here.</p>
      : <div className="mt-4 space-y-4">{data.map(t => { const draft = drafts[t.id] ?? {}; const status = draft.status ?? t.status; const changed = status !== t.status || !!draft.reply?.trim(); return (
        <article key={t.id} className="rounded-lg border border-border bg-card p-4 text-sm">
          <div className="flex flex-wrap items-center gap-2"><span className="font-mono font-semibold">{t.ticket_code}</span><Badge variant={t.status === "resolved" ? "default" : "outline"}>{supportStatusLabel(t.status)}</Badge><Badge variant="outline">{supportCategoryLabel(t.category)}</Badge><span className="text-xs text-muted-foreground">{new Date(t.created_at).toLocaleString()}</span></div>
          <p className="mt-2 text-muted-foreground">From {t.user_name ?? "Unknown member"}{t.user_email ? ` (${t.user_email})` : ""}</p>
          <h3 className="mt-2 break-words text-base font-semibold">{t.subject}</h3>
          <p className="mt-1 whitespace-pre-wrap break-words">{t.description}</p>
          {t.attachment_path && <Button className="mt-2" size="sm" variant="outline" onClick={() => void openSupportAttachment(t.attachment_path!)}><Paperclip aria-hidden="true" />View attachment</Button>}
          {t.replies.length > 0 && <div className="mt-3 space-y-2 border-t border-border pt-3">{t.replies.map(r => <div key={r.id} className="rounded-md bg-primary/5 p-3"><p className="text-xs text-muted-foreground">{r.author_name} · {new Date(r.created_at).toLocaleString()}</p><p className="mt-1 whitespace-pre-wrap break-words">{r.body}</p></div>)}</div>}
          {readOnly ? <p className="mt-4 border-t border-border pt-4 text-xs text-muted-foreground">View only. Replies and status changes are made by the Support and Admin teams.</p> : <div className="mt-4 grid gap-3 border-t border-border pt-4 md:grid-cols-[1fr_11rem]">
            <div className="space-y-1"><Label htmlFor={`reply-${t.id}`}>Reply to the member</Label><Textarea id={`reply-${t.id}`} rows={3} maxLength={5000} value={draft.reply ?? ""} onChange={e => setDrafts({ ...drafts, [t.id]: { ...draft, reply: e.target.value } })} placeholder="Explain the resolution or ask for more detail" /></div>
            <div className="space-y-3"><div className="space-y-1"><Label htmlFor={`status-${t.id}`}>Status</Label><Select value={status} onValueChange={v => setDrafts({ ...drafts, [t.id]: { ...draft, status: v } })}><SelectTrigger id={`status-${t.id}`} aria-label={`Status of ${t.ticket_code}`}><SelectValue /></SelectTrigger><SelectContent>{SUPPORT_STATUSES.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent></Select></div>
              <Button className="w-full" disabled={!changed || busy !== null} onClick={() => void save(t)}>{busy === t.id ? "Saving…" : "Save"}</Button></div>
          </div>}
        </article>); })}</div>}
  </section>;
}
