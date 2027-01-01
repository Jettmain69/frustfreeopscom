import { professionalWording } from "@/lib/member-wording";
import { FALLBACK_REFRESH_MS } from "@/lib/refresh";
import { useCallback, useEffect, useState } from "react";
import { useLiveReload } from "@/hooks/use-live-updates";
import { CalendarClock, Check, Plus, Trash2, Video } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/auth-context";
import { AuthorizePaymentMethodButton } from "@/components/app/AuthorizePaymentMethod";
import { money } from "@/lib/currency";
import { useHighValueEnabled } from "@/hooks/use-feature-flags";
import { HighValueComingSoon } from "@/components/tasks/ComingSoon";
import { formatInZone, isMeetingLink, localTimeZone, zonedTimeToIso } from "@/lib/task-lifecycle";
import { activityForRole, type DashboardRole } from "@/lib/dashboard-activity";

const COMMON_ZONES = ["UTC", "America/New_York", "America/Chicago", "America/Los_Angeles", "Europe/London", "Europe/Berlin", "Asia/Dubai", "Asia/Kolkata", "Asia/Singapore", "Asia/Tokyo", "Australia/Sydney"];
const zones = () => Array.from(new Set([localTimeZone(), ...COMMON_ZONES]));

type Slot = { id: string; starts_at: string; timezone: string };

/** Client: offer 2–4 call times for a scheduled task. */
export function ClientSlotsEditor({ taskId }: { taskId: string }) {
  const { profile } = useAuth();
  const highValueEnabled = useHighValueEnabled();
  const [saved, setSaved] = useState<Slot[]>([]);
  const [booked, setBooked] = useState<boolean>(false);
  const [editing, setEditing] = useState(false);
  const [timeZone, setTimeZone] = useState(localTimeZone());
  const [values, setValues] = useState<string[]>(["", ""]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    const [{ data }, calls] = await Promise.all([
      supabase.from("task_time_slots").select("id, starts_at, timezone").eq("task_id", taskId).order("starts_at"),
      supabase.from("scheduled_calls").select("id").eq("task_id", taskId).in("status", ["booked", "completed"]),
    ]);
    setSaved(data ?? []);
    setBooked((calls.data ?? []).length > 0);
  }, [taskId]);
  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    const filled = values.filter(Boolean);
    if (filled.length < 2 || filled.length > 4) { setError("Add 2 to 4 time slots."); return; }
    const slots = filled.map(v => ({ starts_at: zonedTimeToIso(v, timeZone), timezone: timeZone }));
    if (slots.some(s => !s.starts_at || new Date(s.starts_at).getTime() <= Date.now())) { setError("Each slot must be in the future."); return; }
    setBusy(true); setError("");
    const { error: e } = await supabase.rpc("set_task_time_slots", { _task_id: taskId, _slots: slots });
    setBusy(false);
    if (e) { setError(e.message); return; }
    toast({ title: "Call times saved", description: "Professionals can now book one of these times." });
    setEditing(false); await load();
  };

  if (!highValueEnabled) return <HighValueComingSoon className="mt-4" />;
  if (booked) return <p className="mt-3 text-sm text-muted-foreground">A professional booked a call. See “Scheduled calls” above.</p>;
  if (!profile?.payment_method_on_file) return <div className="mt-4 space-y-3 rounded-md border border-border p-4"><p className="text-sm">Add a payment method to schedule calls for high-value tasks.</p><AuthorizePaymentMethodButton size="sm" /></div>;
  return <div className="mt-4 rounded-md border border-border p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><p className="flex items-center gap-2 text-sm font-semibold"><CalendarClock className="h-4 w-4 text-primary" aria-hidden="true" />Call times for professionals</p>
      {!editing && <Button size="sm" variant="outline" onClick={() => { setEditing(true); setError(""); }}>{saved.length ? "Change times" : "Add call times"}</Button>}</div>
    {!editing && (saved.length ? <ul className="mt-2 space-y-1 text-sm">{saved.map(s => <li key={s.id}>{formatInZone(s.starts_at, s.timezone)}</li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">Add 2–4 times so a professional can book a call to agree on the budget.</p>)}
    {editing && <div className="mt-3 space-y-3">
      <div className="space-y-1"><Label htmlFor={`tz-${taskId}`}>Your timezone</Label>
        <Select value={timeZone} onValueChange={setTimeZone}><SelectTrigger id={`tz-${taskId}`}><SelectValue /></SelectTrigger><SelectContent>{zones().map(z => <SelectItem key={z} value={z}>{z}</SelectItem>)}</SelectContent></Select></div>
      {values.map((v, i) => <div key={i} className="flex items-end gap-2"><div className="flex-1 space-y-1"><Label htmlFor={`slot-${taskId}-${i}`}>Time slot {i + 1}</Label><Input id={`slot-${taskId}-${i}`} type="datetime-local" value={v} onChange={e => setValues(values.map((x, j) => j === i ? e.target.value : x))} /></div>
        {values.length > 2 && <Button size="icon" variant="ghost" aria-label={`Remove time slot ${i + 1}`} onClick={() => setValues(values.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>}</div>)}
      {values.length < 4 && <Button size="sm" variant="ghost" onClick={() => setValues([...values, ""])}><Plus />Add another time</Button>}
      {error && <p role="alert" className="text-sm text-destructive">{professionalWording(error)}</p>}
      <div className="flex gap-2"><Button size="sm" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save call times"}</Button><Button size="sm" variant="outline" onClick={() => setEditing(false)}>Cancel</Button></div>
    </div>}
  </div>;
}

type BoardTask = { id: string; title: string; description: string; category: string; tags: string[]; min_price: number | null; max_price: number | null; deadline: string | null; slots: Slot[] };

/** Worker: scheduled ($400+) tasks with call times to book, shown in the worker's own timezone. */
export function WorkerScheduledBoard({ canBook, isPro, onBooked }: { canBook: boolean; isPro: boolean; onBooked: () => void }) {
  const [tasks, setTasks] = useState<BoardTask[]>([]);
  const highValueEnabled = useHighValueEnabled();
  const [lockedCount, setLockedCount] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!highValueEnabled) { setTasks([]); setLockedCount(0); return; }
    // Without full access, workers only learn how many $400+ projects are waiting; the server returns the projects to Pro workers alone.
    if (!isPro) { const { data } = await supabase.rpc("scheduled_project_count"); setLockedCount(typeof data === "number" ? data : 0); setTasks([]); return; }
    const { data, error } = await supabase.rpc("scheduling_task_board");
    if (!error) setTasks((data as unknown as BoardTask[]) ?? []);
  }, [isPro, highValueEnabled]);
  useEffect(() => { void load(); }, [load]);
  const book = async (slotId: string) => {
    setBusy(slotId);
    const { error } = await supabase.rpc("book_task_call", { _slot_id: slotId });
    setBusy(null);
    if (error) { toast({ variant: "destructive", title: "Could not book this call", description: error.message }); await load(); return; }
    toast({ title: "Call booked", description: "The client has been notified." });
    await load(); onBooked();
  };
  // While the flow is off, the Coming Soon section on the board stands in for this list.
  if (!highValueEnabled) return null;
  if (!isPro) return <section className="mt-8 rounded-lg border border-primary/30 bg-primary/5 p-5" aria-labelledby="scheduled-locked-heading">
    <h2 id="scheduled-locked-heading" className="text-lg font-semibold">High-value projects ($400 and above)</h2>
    <p className="mt-1 text-sm text-muted-foreground">{lockedCount > 0 ? `${lockedCount} ${lockedCount === 1 ? "project is" : "projects are"} open right now. ` : ""}Projects of $400 or more are shown to Pro professionals, who can book the client call and agree the budget.</p>
    <Button asChild size="sm" className="mt-3"><Link to="/upgrade">View Pro options</Link></Button>
  </section>;
  if (!tasks.length) return null;
  const zone = localTimeZone();
  return <section className="mt-8" aria-labelledby="scheduled-board-heading">
    <h2 id="scheduled-board-heading" className="text-xl font-semibold">Scheduled projects — book a call</h2>
    <p className="mt-1 text-sm text-muted-foreground">Larger projects start with a call to agree the budget. Times are shown in your timezone ({zone}).</p>
    <div className="mt-4 grid gap-4">{tasks.map(t => <article key={t.id} className="rounded-lg border border-border bg-card p-5">
      <div className="flex flex-wrap items-center gap-2"><h3 className="break-words font-semibold">{t.title}</h3><Badge variant="outline">{t.category}</Badge><Badge variant="scheduling_open">Scheduled call</Badge></div>
      <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">{t.description}</p>
      <p className="mt-2 text-sm">{t.min_price !== null && t.max_price !== null ? `Client budget ${money(t.min_price)} – ${money(t.max_price)}` : "Budget set after the call"}</p>
      <div className="mt-3 flex flex-wrap gap-2">{t.slots.map(s => <Button key={s.id} size="sm" variant="outline" disabled={!canBook || busy !== null} onClick={() => void book(s.id)}>{busy === s.id ? "Booking…" : formatInZone(s.starts_at, zone)}</Button>)}</div>
      {!canBook && <p className="mt-2 text-xs text-muted-foreground">Complete automated payout verification to start taking tasks.</p>}
    </article>)}</div>
  </section>;
}

type Call = { id: string; task_id: string; task_title: string; task_status: string; client_id: string; worker_id: string; client_name: string; worker_name: string; scheduled_at: string; timezone: string; status: string; meeting_link: string | null; proposal: { id: string; amount: number; proposed_by: string; status: string } | null };

/** Both parties: booked calls, then the Finalise Budget step once the call time has passed. */
export function ScheduledCallsPanel({ userId, role, refreshKey, onChanged }: { userId: string; role: DashboardRole; refreshKey?: number; onChanged: () => void }) {
  const highValueEnabled = useHighValueEnabled();
  const [calls, setCalls] = useState<Call[]>([]);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [editingLink, setEditingLink] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("my_scheduled_calls");
    if (!error) setCalls(activityForRole((data as unknown as Call[]) ?? [], userId, role));
  }, [userId, role]);
  useEffect(() => { void load(); }, [load, refreshKey]);
  useEffect(() => { const tick = window.setInterval(() => setNow(Date.now()), 15000); const id = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, FALLBACK_REFRESH_MS); return () => { window.clearInterval(tick); window.clearInterval(id); }; }, [load]);
  useLiveReload(() => void load());
  const propose = async (callId: string) => {
    const raw = (amounts[callId] ?? "").trim();
    if (!/^\d+(\.\d{1,2})?$/.test(raw) || Number(raw) <= 0) { toast({ variant: "destructive", title: "Enter a positive USD amount" }); return; }
    setBusy(callId);
    const { error } = await supabase.rpc("propose_task_budget", { _call_id: callId, _amount: Number(raw) });
    setBusy(null);
    if (error) { toast({ variant: "destructive", title: "Proposal not sent", description: error.message }); return; }
    toast({ title: "Budget proposed", description: "The other party needs to confirm it." });
    setAmounts({ ...amounts, [callId]: "" }); await load();
  };
  const confirm = async (proposalId: string) => {
    setBusy(proposalId);
    const { error } = await supabase.rpc("confirm_task_budget", { _proposal_id: proposalId });
    setBusy(null);
    if (error) { toast({ variant: "destructive", title: "Could not confirm", description: error.message }); return; }
    toast({ title: "Price finalised", description: "The client can now pay to start the project." });
    await load(); onChanged();
  };
  const saveLink = async (callId: string) => {
    const raw = (links[callId] ?? "").trim();
    if (!isMeetingLink(raw)) { toast({ variant: "destructive", title: "Enter a meeting link starting with https://" }); return; }
    setBusy(callId);
    const { error } = await supabase.rpc("set_call_meeting_link", { _call_id: callId, _link: raw });
    setBusy(null);
    if (error) { toast({ variant: "destructive", title: "Meeting link not saved", description: error.message }); return; }
    toast({ title: "Meeting link saved", description: "The other person has been notified." });
    setEditingLink(null); await load();
  };
  const notAFit = async (callId: string) => {
    if (!window.confirm("Close this call and keep the task open for other professionals? The meeting link is removed and no fee is charged.")) return;
    setBusy(callId);
    const { error } = await supabase.rpc("reject_call_worker", { _call_id: callId });
    setBusy(null);
    if (error) { toast({ variant: "destructive", title: "Could not close the call", description: error.message }); return; }
    toast({ title: "Call closed", description: "Your task stays open. When the next professional books a call, you can add a new meeting link." });
    await load(); onChanged();
  };
  const active = calls.filter(c => c.task_status === "scheduling_open" && c.status === "booked");
  if (!active.length) return null;
  if (!highValueEnabled) return <section className="mt-8" aria-labelledby="scheduled-calls-heading"><h2 id="scheduled-calls-heading" className="text-xl font-semibold">Scheduled calls</h2><HighValueComingSoon className="mt-4" /></section>;
  const zone = localTimeZone();
  return <section className="mt-8" aria-labelledby="scheduled-calls-heading">
    <h2 id="scheduled-calls-heading" className="text-xl font-semibold">Scheduled calls</h2>
    <div className="mt-4 grid gap-4">{active.map(c => {
      const isClient = c.client_id === userId;
      const passed = new Date(c.scheduled_at).getTime() <= now;
      const p = c.proposal?.status === "pending" ? c.proposal : null;
      return <article key={c.id} className="rounded-lg border border-border bg-card p-5">
        <div className="flex flex-wrap items-center gap-2"><h3 className="break-words font-semibold">{c.task_title}</h3><Badge variant="outline">{isClient ? `With ${c.worker_name}` : `With ${c.client_name}`}</Badge></div>
        <p className="mt-2 flex items-center gap-2 text-sm"><CalendarClock className="h-4 w-4 text-primary" aria-hidden="true" />{formatInZone(c.scheduled_at, zone)}</p>
        <div className="mt-3 rounded-md border border-border p-3">
          <p className="flex items-center gap-2 text-sm font-semibold"><Video className="h-4 w-4 text-primary" aria-hidden="true" />Meeting link</p>
          {c.meeting_link && isMeetingLink(c.meeting_link) && editingLink !== c.id
            ? <div className="mt-2 flex flex-wrap items-center gap-2"><Button asChild size="sm"><a href={c.meeting_link} target="_blank" rel="noopener noreferrer"><Video />Join Call</a></Button><span className="min-w-0 break-all text-xs text-muted-foreground">{c.meeting_link}</span><Button size="sm" variant="ghost" onClick={() => { setLinks({ ...links, [c.id]: c.meeting_link ?? "" }); setEditingLink(c.id); }}>Change link</Button></div>
            : <div className="mt-2 flex flex-wrap items-end gap-2"><div className="min-w-56 flex-1 space-y-1"><Label htmlFor={`link-${c.id}`}>Google Meet, Zoom or calendar link</Label><Input id={`link-${c.id}`} type="url" placeholder="https://meet.google.com/…" value={links[c.id] ?? ""} onChange={e => setLinks({ ...links, [c.id]: e.target.value })} /></div>
              <Button size="sm" disabled={busy !== null} onClick={() => void saveLink(c.id)}>Save link</Button>{editingLink === c.id && <Button size="sm" variant="outline" onClick={() => setEditingLink(null)}>Cancel</Button>}</div>}
          {!c.meeting_link && <p className="mt-2 text-xs text-muted-foreground">Either of you can add the link. The other person gets a notification.</p>}
        </div>
        {!passed && <p className="mt-2 text-sm text-muted-foreground">After the call, you’ll both finalise the budget here.</p>}
        {passed && <div className="mt-4 border-t border-border pt-4">
          <h4 className="font-semibold">Finalise Budget</h4>
          {p && <div className="mt-2 flex flex-wrap items-center gap-3"><p className="text-sm">{p.proposed_by === userId ? "You proposed" : `${isClient ? c.worker_name : c.client_name} proposed`} <span className="font-semibold tabular-nums">{money(p.amount)}</span></p>
            {p.proposed_by !== userId ? <Button size="sm" disabled={busy !== null} onClick={() => void confirm(p.id)}><Check />Confirm {money(p.amount)}</Button> : <span className="text-sm text-muted-foreground">Waiting for confirmation</span>}</div>}
          <div className="mt-3 flex flex-wrap items-end gap-2"><div className="space-y-1"><Label htmlFor={`budget-${c.id}`}>{p ? "Propose a different amount" : "Propose final amount (USD)"}</Label><CurrencyInput id={`budget-${c.id}`} min="0.01" value={amounts[c.id] ?? ""} onChange={e => setAmounts({ ...amounts, [c.id]: e.target.value })} /></div>
            <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void propose(c.id)}>Propose</Button></div>
          {isClient && <Button className="mt-3" size="sm" variant="ghost" disabled={busy !== null} onClick={() => void notAFit(c.id)}>Not a potential professional for this project</Button>}
        </div>}
      </article>;
    })}</div>
  </section>;
}
