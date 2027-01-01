import { memberRoleLabel } from "@/lib/member-wording";
import { FALLBACK_REFRESH_MS } from "@/lib/refresh";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { LoaderCircle, Send, ShieldAlert } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { AppLayout } from "@/components/app/AppLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { directUnreadKey } from "@/hooks/use-direct-messages";
import { teamCan } from "@/lib/team-access";
import { DIRECT_MESSAGE_MAX, canStartMemberChat, directMessageError, unreadForViewer, type DirectThread, type DirectThreadSummary } from "@/lib/direct-messages";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const when = (v: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(v));

/** One conversation. `memberId` is set when a team member reads a member's conversation; without it the signed-in person reads their own conversation with the team. */
function Conversation({ memberId, readOnly }: { memberId: string | null; readOnly?: boolean }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const asStaff = memberId !== null;
  const key = ["direct-thread", memberId ?? user?.id];
  const [body, setBody] = useState("");
  const [warning, setWarning] = useState(false);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const { data, isLoading, error } = useQuery({
    queryKey: key,
    enabled: Boolean(user),
    refetchInterval: FALLBACK_REFRESH_MS,
    queryFn: async () => { const { data, error } = await supabase.rpc("direct_thread", memberId ? { _member_id: memberId } : {}); if (error) throw error; return data as unknown as DirectThread; },
  });
  const unread = data ? unreadForViewer(data.messages, asStaff) : 0;
  const count = data?.messages.length ?? 0;
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [count]);
  // Opening the conversation marks the other side's messages as read.
  useEffect(() => {
    // A team role that only reads members' conversations leaves their messages unread for the teams that answer them.
    if (!unread || (readOnly && asStaff)) return;
    void supabase.rpc("mark_direct_messages_read", memberId ? { _member_id: memberId } : {}).then(() => {
      void qc.invalidateQueries({ queryKey: directUnreadKey(user?.id) });
      void qc.invalidateQueries({ queryKey: ["direct-threads"] });
    });
  }, [unread, readOnly, asStaff, memberId, qc, user?.id]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const problem = directMessageError(body);
    if (problem) { toast({ variant: "destructive", title: problem }); return; }
    setBusy(true);
    const { error: failed } = await supabase.rpc("send_direct_message", { _member_id: memberId ?? user!.id, _body: body.trim(), _kind: asStaff && warning ? "warning" : "message" });
    setBusy(false);
    if (failed) { toast({ variant: "destructive", title: "Your message could not be sent", description: failed.message }); return; }
    setBody(""); setWarning(false);
    void qc.invalidateQueries({ queryKey: key });
    void qc.invalidateQueries({ queryKey: ["direct-threads"] });
  };

  if (isLoading) return <LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading messages" />;
  if (error || !data) return <p role="alert" className="text-sm text-destructive">This conversation could not be loaded.</p>;
  return <section aria-label="Conversation" className="flex min-h-[28rem] flex-col rounded-lg border border-border bg-card">
    <header className="border-b border-border px-5 py-4">
      <h2 className="font-semibold">{asStaff ? data.member.name || "Member" : "FrustFreeOps team"}</h2>
      <p className="text-xs text-muted-foreground">{asStaff ? [data.member.email, data.member.role && memberRoleLabel(data.member.role)].filter(Boolean).join(" · ") : "Only you and the FrustFreeOps team can see this conversation."}</p>
    </header>
    <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4" style={{ maxHeight: "55vh" }}>
      {!data.messages.length && <p className="py-10 text-center text-sm text-muted-foreground">{asStaff ? readOnly ? "No messages yet." : "No messages yet. Write the first one below." : "No messages yet. Notices and warnings from the team will show here, and you can write to the team below."}</p>}
      {data.messages.map(m => {
        const mine = m.from_staff === asStaff;
        return <article key={m.id} className={cn("max-w-[85%] rounded-lg px-4 py-3 text-sm", mine ? "ml-auto bg-primary/10" : "bg-muted", m.kind === "warning" && "border-2 border-destructive/60 bg-destructive/10")}>
          <p className="mb-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{m.from_staff ? `${m.sender_name} · FrustFreeOps team` : m.sender_name}</span>
            {m.kind === "warning" && <Badge variant="destructive" className="gap-1"><ShieldAlert className="h-3 w-3" aria-hidden="true" />Warning</Badge>}
            {m.report_code && <span>About report {m.report_code}</span>}
          </p>
          <p className="whitespace-pre-wrap break-words leading-6">{m.body}</p>
          <time className="mt-1 block text-xs text-muted-foreground" dateTime={m.created_at}>{when(m.created_at)}</time>
        </article>;
      })}
      <div ref={end} />
    </div>
    {readOnly ? <p className="border-t border-border px-5 py-4 text-sm text-muted-foreground">View only. Your team role can read this conversation but not reply.</p> : <form onSubmit={send} className="space-y-3 border-t border-border px-5 py-4">
      <Label htmlFor="direct-message" className="sr-only">Your message</Label>
      <Textarea id="direct-message" rows={3} maxLength={DIRECT_MESSAGE_MAX} placeholder={asStaff ? "Write to this member…" : "Write to the FrustFreeOps team…"} value={body} onChange={e => setBody(e.target.value)} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        {asStaff ? <div className="flex items-center gap-2"><Checkbox id="direct-warning" checked={warning} onCheckedChange={v => setWarning(v === true)} /><Label htmlFor="direct-warning" className="font-normal">Send as a warning</Label></div> : <span />}
        <Button type="submit" disabled={busy || !body.trim()}><Send aria-hidden="true" />{busy ? "Sending…" : "Send"}</Button>
      </div>
    </form>}
  </section>;
}

function ThreadList({ selected, onSelect }: { selected: string | null; onSelect: (id: string) => void }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["direct-threads"],
    refetchInterval: FALLBACK_REFRESH_MS,
    queryFn: async () => { const { data, error } = await supabase.rpc("admin_direct_threads"); if (error) throw error; return data as unknown as DirectThreadSummary[]; },
  });
  return <nav aria-label="Member conversations" className="rounded-lg border border-border bg-card p-2">
    {isLoading && <LoaderCircle className="m-3 h-5 w-5 animate-spin text-primary" aria-label="Loading conversations" />}
    {error && <p role="alert" className="p-3 text-sm text-destructive">Conversations could not be loaded.</p>}
    {data && !data.length && <p className="p-3 text-sm text-muted-foreground">No conversations yet. Start one from a report or from the Users list in Admin.</p>}
    <ul className="space-y-1">{data?.map(t => <li key={t.member_id}>
      <button type="button" onClick={() => onSelect(t.member_id)} aria-current={selected === t.member_id || undefined} className={cn("w-full rounded-md px-3 py-2.5 text-left transition-colors hover:bg-muted", selected === t.member_id && "bg-primary/10")}>
        <span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-semibold">{t.name || t.email}</span>{t.unread > 0 && <Badge aria-label={`${t.unread} unread`}>{t.unread}</Badge>}</span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">{t.last_kind === "warning" ? "Warning: " : t.last_from_staff ? "Team: " : ""}{t.last_body}</span>
      </button>
    </li>)}</ul>
    <button type="button" onClick={() => onSelect("me")} className={cn("mt-2 w-full rounded-md border-t border-border px-3 py-2.5 text-left text-xs font-medium text-muted-foreground hover:bg-muted", selected === "me" && "bg-primary/10 text-foreground")}>Messages sent to me</button>
  </nav>;
}

const Messages = () => {
  const { teamRole, viewOnly } = useAuth();
  const [params, setParams] = useSearchParams();
  const staff = canStartMemberChat(teamRole);
  const raw = params.get("member") ?? "";
  const selected = staff && (raw === "me" || UUID.test(raw)) ? raw : null;
  const select = (id: string) => setParams(prev => { const next = new URLSearchParams(prev); next.set("member", id); return next; });
  if (!staff) return <AppLayout eyebrow="Messages" title="How can we help you ?" description="Your private conversation with the FrustFreeOps team. Notices and warnings from the team arrive here.">
    <div className="max-w-3xl"><Conversation memberId={null} /></div>
  </AppLayout>;
  return <AppLayout eyebrow="Messages" title="Member messages" description="Private conversations between the team and individual clients or professionals. Members can only write to the team, never to each other.">
    <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
      <ThreadList selected={selected} onSelect={select} />
      {selected ? <Conversation key={selected} memberId={selected === "me" ? null : selected} readOnly={selected === "me" ? viewOnly : !teamCan(teamRole, "messages")} /> : <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Choose a conversation, or start one from a report or the Users list in Admin.</p>}
    </div>
  </AppLayout>;
};
export default Messages;
