import { professionalWording } from "@/lib/member-wording";
import { ClientQuotationList } from "./ClientQuotationList";
import { FALLBACK_REFRESH_MS } from "@/lib/refresh";
import { useEffect, useState } from "react";
import { ProTag } from "@/components/ProTag";
import type { FormEvent, ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, ExternalLink, LoaderCircle, Lock, MessageSquare, Send, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { useNotifications } from "@/hooks/use-notifications";
import { quoteCenterKey, useHiddenQuotes, useQuoteCenter } from "@/hooks/use-quotes";
import { toast } from "@/hooks/use-toast";
import { usePayoutGate } from "@/hooks/use-payout-gate";
import { money } from "@/lib/currency";
import { postedAgo } from "@/lib/explorer";
import { QUOTE_LIMITS, canDecideQuote, canSendQuote, canUseQuotations, quoteOfferError, todayIso, type QuoteRequest, type QuoteThread } from "@/lib/quotes";
import { priceBandByKey, priceBandLabel } from "@/lib/tasks";
import { AppLayout } from "@/components/app/AppLayout";
import { UserAvatar } from "@/components/app/UserAvatar";
import { RequestQuotationButton } from "@/components/tasks/RequestQuotationButton";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const day = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(`${value}T12:00:00`));
const dateTime = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
const timeline = (r: QuoteRequest) => r.start_date && r.target_date ? `${day(r.start_date)} – ${day(r.target_date)}` : r.target_date ? `Complete by ${day(r.target_date)}` : r.start_date ? `Start from ${day(r.start_date)}` : "Flexible";
const FeaturedBadge = () => <Badge className="shrink-0 gap-1"><Sparkles className="h-3 w-3" aria-hidden="true" />Featured</Badge>;
const emptyBox = "rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground";

/** One conversation between the client and one worker about a quotation request. Both sides see the same messages. */
function QuoteConversation({ request, workerId, asWorker }: { request: QuoteRequest; workerId: string; asWorker: boolean }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { quoteNotifications, markQuoteRead } = useNotifications();
  const [body, setBody] = useState("");
  const [formError, setFormError] = useState("");
  const key = ["quote-messages", request.id, workerId];
  const messages = useQuery({
    queryKey: key, refetchInterval: FALLBACK_REFRESH_MS,
    queryFn: async () => { const { data, error } = await supabase.from("quote_messages").select("*").eq("quote_request_id", request.id).eq("worker_id", workerId).order("created_at", { ascending: true }); if (error) throw error; return data; },
  });
  // Opening the conversation marks its alert as read.
  const unreadId = quoteNotifications.find(n => !n.read_at && n.quote_request_id === request.id && n.worker_id === workerId)?.id;
  useEffect(() => { if (unreadId) void markQuoteRead(unreadId); }, [unreadId]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = useMutation({
    mutationFn: async (input: { body: string; amount: number | null }) => {
      const { error } = await supabase.rpc("send_quote_message", { _quote_id: request.id, _worker_id: workerId, _body: input.body, _amount: input.amount ?? undefined });
      if (error) throw error;
    },
    onSuccess: async () => { setBody(""); await Promise.all([queryClient.invalidateQueries({ queryKey: key }), queryClient.invalidateQueries({ queryKey: quoteCenterKey(user?.id) })]); },
    onError: (e: Error) => setFormError(e.message),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const text = body.trim();
    if (!text) { setFormError("Write a message first."); return; }
    setFormError(""); send.mutate({ body: text, amount: null });
  };
  const list = messages.data ?? [];
  return (
    <div className="rounded-lg border border-border bg-card">
      <div className="max-h-[28rem] space-y-4 overflow-y-auto p-5" aria-live="polite">
        {messages.isLoading ? <LoaderCircle className="h-5 w-5 animate-spin text-primary" aria-label="Loading messages" />
          : messages.isError ? <p role="alert" className="text-sm text-destructive">Messages could not be loaded. Please refresh.</p>
          : !list.length ? <p className="text-sm text-muted-foreground">{asWorker ? "No messages yet." : "No messages yet."}</p>
          : list.map(m => { const mine = m.sender_id === user?.id; return (
            <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[85%] rounded-lg border p-3", mine ? "border-primary/30 bg-primary/10" : "border-border bg-background")}>
                <p className="text-xs font-medium text-muted-foreground">{mine ? "You" : m.sender_name} · <time dateTime={m.created_at}>{dateTime(m.created_at)}</time></p>
                {m.quoted_amount != null && <p className="mt-2 text-base font-semibold text-primary">Quote: {money(Number(m.quoted_amount))}</p>}
                <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6">{m.body}</p>
              </div>
            </div>); })}
      </div>
      {request.status === "open" || request.threads.some(t => t.worker_id === workerId && t.offer_status === "accepted") ? (
        <form className="space-y-3 border-t border-border p-5" onSubmit={submit} noValidate>
          <div className="space-y-2"><Label htmlFor="quote-message">{asWorker ? "Your response" : "Your reply"}</Label><Textarea id="quote-message" rows={3} maxLength={QUOTE_LIMITS.messageMax} value={body} onChange={e => setBody(e.target.value)} placeholder={asWorker ? "How you would approach this, your timeline and any questions." : "Answer questions or ask for more detail."} /></div>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <span />
            <Button type="submit" disabled={send.isPending}>{send.isPending ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Send aria-hidden="true" />}{send.isPending ? "Sending…" : "Send"}</Button>
          </div>
          {formError && <p role="alert" className="text-sm text-destructive">{professionalWording(formError)}</p>}
        </form>
      ) : <p className="border-t border-border p-5 text-sm text-muted-foreground">This quotation request is closed. The conversation is kept for reference.</p>}
    </div>
  );
}

/** The client's view of one worker's quote: accept it (the rest are rejected and the request closes), reject it, then pay to start the task. */
function ClientQuoteActions({ request, thread: t }: { request: QuoteRequest; thread: QuoteThread }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [deadline, setDeadline] = useState(request.target_date && request.target_date >= todayIso() ? request.target_date : "");
  const decide = useMutation({
    mutationFn: async (accept: boolean) => { const { error } = await supabase.rpc("decide_quote_offer", { _offer_id: t.offer_id!, _accept: accept }); if (error) throw error; return accept; },
    onSuccess: async accept => {
      await queryClient.invalidateQueries({ queryKey: quoteCenterKey(user?.id) });
      toast(accept ? { title: "Quote accepted", description: "The other quotes were rejected. Pay to start the task with this professional." } : { title: "Quote rejected", description: "The request stays open for other quotes." });
    },
    onError: (e: Error) => toast({ variant: "destructive", title: "Could not save your decision", description: e.message }),
  });
  const pay = useMutation({
    mutationFn: async () => { const { data, error } = await supabase.rpc("start_quote_post", { _offer_id: t.offer_id!, _deadline: new Date(`${deadline || "2099-01-01"}T23:59:00`).toISOString() }); if (error) throw error; return data as { id: string }; },
    // The usual milestone review and payment step takes over from here.
    onSuccess: post => { void queryClient.invalidateQueries({ queryKey: quoteCenterKey(user?.id) }); navigate(`/dashboard?post=${post.id}`); },
    onError: (e: Error) => toast({ variant: "destructive", title: "Could not start the payment step", description: e.message }),
  });
  if (!t.offer_id) return <p className="mt-3 text-sm text-muted-foreground">{t.latest_amount != null ? <>Mentioned price: <strong className="text-primary">{money(Number(t.latest_amount))}</strong></> : "No quote yet"}</p>;
  const busy = decide.isPending || pay.isPending;
  return (
    <div className="mt-3 space-y-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p>Quote: <strong className="text-base text-primary">{money(Number(t.offer_amount))}</strong></p>
        <Badge variant={t.offer_status === "accepted" ? "default" : t.offer_status === "rejected" ? "secondary" : "outline"}>{t.offer_status === "accepted" ? "Accepted" : t.offer_status === "rejected" ? "Rejected" : "Waiting for your decision"}</Badge>
      </div>
      <p className="whitespace-pre-wrap break-words leading-6 text-muted-foreground">{t.offer_details}</p>
      {canDecideQuote(request, t) && <div className="flex flex-wrap gap-2">
        <AlertDialog>
          <AlertDialogTrigger asChild><Button size="sm" disabled={busy}>Accept</Button></AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Accept this quote for {money(Number(t.offer_amount))}?</AlertDialogTitle><AlertDialogDescription>Every other quote on this request is rejected and the request closes to new quotes. You then pay to start the task with {t.worker_name}.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Not yet</AlertDialogCancel><AlertDialogAction onClick={() => decide.mutate(true)}>Accept quote</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => decide.mutate(false)}>Reject</Button>
      </div>}
      {t.offer_status === "accepted" && (t.offer_task_id
        ? <p className="font-medium">Paid — <Link to="/dashboard" className="text-primary underline">open the task in your Tasks</Link>.</p>
        : <div className="space-y-2 rounded-md border border-primary/40 p-3">
            {!t.offer_post_id && <div className="space-y-1"><Label htmlFor={`quote-deadline-${t.offer_id}`}>Deadline for the work</Label><Input id={`quote-deadline-${t.offer_id}`} type="date" min={todayIso()} value={deadline} onChange={e => setDeadline(e.target.value)} /></div>}
            <Button size="sm" disabled={busy || (!t.offer_post_id && !deadline)} onClick={() => pay.mutate()}>{pay.isPending ? "Preparing…" : "Review milestones & pay"}</Button>
            <p className="text-xs text-muted-foreground">After payment the task goes to {t.worker_name} to confirm the agreement and start work.</p>
          </div>)}
    </div>
  );
}

/** The worker's side: "I am interested" opens the quote form; the quote can be updated until the client decides, then the conversation continues below. */
function WorkerQuote({ request, startOpen }: { request: QuoteRequest; startOpen: boolean }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const mine = request.threads.find(t => t.worker_id === user?.id);
  const { verified, requirePayout } = usePayoutGate();
  const [, setParams] = useSearchParams();
  const [editing, setEditing] = useState(startOpen && !mine?.offer_id && verified);
  const [amount, setAmount] = useState(mine?.offer_amount != null ? String(mine.offer_amount) : "");
  const [details, setDetails] = useState(mine?.offer_details ?? "");
  const [formError, setFormError] = useState("");
  const send = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc("submit_quote_offer", { _quote_id: request.id, _amount: Number(amount), _details: details.trim() }); if (error) throw error; },
    onSuccess: async () => {
      setEditing(false); setFormError("");
      await Promise.all([queryClient.invalidateQueries({ queryKey: quoteCenterKey(user?.id) }), queryClient.invalidateQueries({ queryKey: ["quote-messages", request.id, user?.id] })]);
      setParams(previous => {
        const next = new URLSearchParams(previous);
        next.set("show", "sent");
        next.delete("interested");
        return next;
      }, { replace: true });
      toast({ title: "Quote sent", description: "The client is notified and will accept or reject it." });
    },
    onError: (e: Error) => setFormError(e.message),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const problem = quoteOfferError(amount, details);
    if (problem) { setFormError(problem); return; }
    setFormError(""); send.mutate();
  };
  const canQuote = canSendQuote(request, mine);
  return (
    <div className="space-y-4">
      {mine?.offer_id && <div className="space-y-2 rounded-lg border border-border bg-card p-5 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p>Your quote: <strong className="text-base text-primary">{money(Number(mine.offer_amount))}</strong></p>
          <Badge variant={mine.offer_status === "accepted" ? "default" : mine.offer_status === "rejected" ? "secondary" : "outline"}>{mine.offer_status === "accepted" ? "Accepted" : mine.offer_status === "rejected" ? "Rejected" : "Waiting for the client"}</Badge>
        </div>
        <p className="whitespace-pre-wrap break-words leading-6 text-muted-foreground">{mine.offer_details}</p>
        {mine.offer_status === "accepted" && <p className="font-medium">{mine.offer_task_id ? <>The client paid. <Link to="/dashboard" className="text-primary underline">Open your Tasks</Link> to confirm the agreement and start.</> : "The client accepted your quote. Once they pay, the task appears in your Tasks."}</p>}
        {canQuote && !editing && <Button size="sm" variant="outline" onClick={() => setEditing(true)}>Update my quote</Button>}
      </div>}
      {!mine?.offer_id && canQuote && !editing && <div className="rounded-lg border border-primary/40 bg-primary/5 p-5">
        <p className="text-sm text-muted-foreground">Tell the client you want this project and send your price. Other professionals can quote too; the client picks one.</p>
        <Button className="mt-3" onClick={() => { if (requirePayout()) setEditing(true); }}>I am interested</Button>
      </div>}
      {canQuote && editing && <form className="space-y-3 rounded-lg border border-primary/40 bg-card p-5" onSubmit={submit} noValidate>
        <div className="w-full space-y-2 sm:w-56"><Label htmlFor="quote-offer-amount">Your price in USD</Label><CurrencyInput id="quote-offer-amount" min="0" placeholder="0.00" value={amount} onChange={e => setAmount(e.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor="quote-offer-details">What your quote covers</Label><Textarea id="quote-offer-details" rows={5} maxLength={QUOTE_LIMITS.detailsMax} value={details} onChange={e => setDetails(e.target.value)} placeholder="Your approach, what you will deliver, your timeline and anything the client should know." /></div>
        <div className="flex flex-wrap gap-2"><Button type="submit" disabled={send.isPending}>{send.isPending ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Send aria-hidden="true" />}{send.isPending ? "Sending…" : mine?.offer_id ? "Update quote" : "Send quote"}</Button><Button type="button" variant="ghost" disabled={send.isPending} onClick={() => { setEditing(false); setFormError(""); }}>Cancel</Button></div>
        {formError && <p role="alert" className="text-sm text-destructive">{professionalWording(formError)}</p>}
      </form>}
      {!mine && !canQuote && <p className={emptyBox}>This quotation request is closed to new quotes.</p>}
      {mine && <div className="space-y-3"><h3 className="text-base font-semibold">Conversation with the client</h3><QuoteConversation request={request} workerId={user!.id} asWorker /></div>}
    </div>
  );
}

function QuoteDetail({ request, workerParam, interested, onBack, onPickWorker }: { request: QuoteRequest; workerParam: string | null; interested: boolean; onBack: () => void; onPickWorker: (workerId: string | null) => void }) {
  const { user, role, viewOnly } = useAuth();
  const queryClient = useQueryClient();
  const band = priceBandByKey(request.budget_band);
  const close = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc("close_quote_request", { _quote_id: request.id }); if (error) throw error; },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: quoteCenterKey(user?.id) }); toast({ title: "Quotation request closed", description: "Professionals can no longer respond. Your conversations are kept." }); },
    onError: (e: Error) => toast({ variant: "destructive", title: "Could not close this request", description: e.message }),
  });
  const Section = ({ title, children }: { title: string; children: ReactNode }) => <div><h3 className="text-sm font-semibold">{title}</h3><div className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">{children}</div></div>;
  const activeThread = request.mine ? request.threads.find(t => t.worker_id === workerParam) : undefined;
  const [detailParams] = useSearchParams();
  if (detailParams.get("detail") === "offer" && activeThread) return <section className="space-y-4">
    <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft />Back to request</Button>
    <div className="rounded-lg border bg-card p-5">
      <h2 className="text-xl font-semibold">{request.title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">Quotation from {activeThread.worker_name}</p>
      <ClientQuoteActions key={activeThread.worker_id} request={request} thread={activeThread} />
    </div>
    <QuoteConversation request={request} workerId={activeThread.worker_id} asWorker={false} />
  </section>;
  const canRespond = !request.mine && role === "worker" && !!user;
  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft aria-hidden="true" />All quotation requests</Button>
      <article className={cn("space-y-5 rounded-lg border bg-card p-5 sm:p-6", request.featured ? "border-2 border-primary/50" : "border-border")}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3"><UserAvatar name={request.client_name} path={request.client_avatar_url} className="h-10 w-10" /><div className="min-w-0"><p className="truncate text-sm font-semibold">{request.mine ? "You" : request.client_name}</p><p className="text-xs text-muted-foreground">{postedAgo(request.created_at)}</p></div></div>
          <div className="flex flex-wrap items-center gap-2">{request.featured && <FeaturedBadge />}<Badge variant={request.status === "open" ? "outline" : "secondary"}>{request.status === "open" ? "Open" : "Closed"}</Badge></div>
        </div>
        <div><h2 className="break-words text-2xl font-semibold">{request.title}</h2><p className="mt-1 text-sm text-muted-foreground">{request.category}</p></div>
        <Section title="Project overview">{request.brief}</Section>
        <Section title="Goals and success criteria">{request.goals}</Section>
        <Section title="Deliverables">{request.deliverables}</Section>
        {request.requirements && <Section title="Skills, tools and experience needed">{request.requirements}</Section>}
        <div className="grid gap-5 border-t border-border pt-5 sm:grid-cols-2">
          <Section title="Budget range">{band ? priceBandLabel(band) : "Not decided yet"}</Section>
          <Section title="Timeline"><span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4" aria-hidden="true" />{timeline(request)}</span></Section>
        </div>
        {request.reference_url && /^https:\/\//i.test(request.reference_url) && <a href={request.reference_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 break-all text-sm font-medium text-primary underline"><ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />Open reference link</a>}
        {request.tags.length > 0 && <div className="flex flex-wrap gap-2">{request.tags.map(tag => <Badge key={tag} variant="secondary">{tag}</Badge>)}</div>}
        {request.mine && request.status === "open" && (
          <AlertDialog>
            <AlertDialogTrigger asChild><Button variant="outline" size="sm" disabled={close.isPending}>Close this request</Button></AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader><AlertDialogTitle>Close this quotation request?</AlertDialogTitle><AlertDialogDescription>Professionals will no longer be able to respond and it leaves Home. Your conversations are kept. This cannot be undone.</AlertDialogDescription></AlertDialogHeader>
              <AlertDialogFooter><AlertDialogCancel>Keep it open</AlertDialogCancel><AlertDialogAction onClick={() => close.mutate()}>Close request</AlertDialogAction></AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </article>

      <section aria-labelledby="quote-responses-heading" className="space-y-4">
        <h2 id="quote-responses-heading" className="inline-flex items-center gap-2 text-xl font-semibold"><MessageSquare className="h-5 w-5 text-primary" aria-hidden="true" />{request.mine ? `Quotes and responses (${request.threads.length})` : "Your quote"}</h2>
        {request.mine ? (
          !request.threads.length ? <p className={emptyBox}>No quotes yet. Several professionals can send a quote; each one appears here for you to accept or reject.</p> : <>
            <ul className="grid gap-3 sm:grid-cols-2">
              {request.threads.map(t => (
                <li key={t.worker_id} className={cn("rounded-lg border bg-card p-4", activeThread?.worker_id === t.worker_id ? "border-primary" : "border-border")}>
                  <div className="flex items-center gap-3"><UserAvatar name={t.worker_name} path={t.worker_avatar_url} className="h-10 w-10" /><div className="min-w-0"><p className="truncate text-sm font-semibold">{t.worker_name}</p><p className="text-xs text-muted-foreground">{t.message_count} {t.message_count === 1 ? "message" : "messages"} · {dateTime(t.last_message_at)}</p></div></div>
                  <ClientQuoteActions request={request} thread={t} />
                  <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" onClick={() => onPickWorker(t.worker_id)}>Open conversation</Button><Button size="sm" variant="outline" asChild><Link to={`/workers/${t.worker_id}`}>View profile</Link></Button></div>
                </li>))}
            </ul>
            {activeThread && <div className="space-y-3"><h3 className="text-base font-semibold">Conversation with {activeThread.worker_name}</h3><QuoteConversation key={activeThread.worker_id} request={request} workerId={activeThread.worker_id} asWorker={false} /></div>}
          </>
        ) : canRespond ? <WorkerQuote request={request} startOpen={interested} />
          : viewOnly ? <p className={emptyBox}>View only. Team accounts can read this brief but cannot send a quote.</p>
          : <p className={emptyBox}>Only professionals can respond to a quotation request. Switch to your Professional role from the account menu to respond.</p>}
      </section>
    </div>
  );
}

/** Quotations: all workers and Pro clients. Clients manage their requests and read responses; workers browse open requests and respond. */
const Quotes = () => {
  const { user, role, profile, viewOnly } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { data, isLoading, error } = useQuoteCenter();
  const isClient = role === "client";
  const requestId = params.get("request");
  const requestedSection = params.get("show");
  const show = requestedSection === "mine" || requestedSection === "sent" ? "sent" : requestedSection === "history" ? "history" : "open";
  const update = (changes: Record<string, string | null>) => setParams(prev => { const next = new URLSearchParams(prev); for (const [k, v] of Object.entries(changes)) { if (v) next.set(k, v); else next.delete(k); } return next; });
  const all = data ?? [];
  const selected = requestId ? all.find(r => r.id === requestId) : undefined;
  const { hiddenIds, restore } = useHiddenQuotes();
  const workerRequests = all.filter(r => !r.mine).map(request => ({
    request, thread: request.threads.find(t => t.worker_id === user?.id),
  }));
  const available = workerRequests.filter(({ request, thread }) => request.status === "open" && !thread?.offer_id);
  const hidden = available.filter(({ request, thread }) => !thread && hiddenIds.has(request.id));
  const open = available.filter(({ request, thread }) => thread || !hiddenIds.has(request.id));
  const history = workerRequests.filter(({ request, thread }) => thread?.offer_id || (thread && request.status === "closed"));
  const sent = history.filter(({ request, thread }) => request.status === "open" && thread?.offer_status === "pending");
  const groups = { open, sent, history };
  const labels = { open: "Open requests", sent: "Sent quotes", history: "History" } as const;
  const empty = { open: "No open requests available to quote on.", sent: "No quotes awaiting a client decision.", history: "Your quotation history will appear here." };
  if (!canUseQuotations(profile?.plan, role) && !viewOnly) return (
    <AppLayout eyebrow="Quotations" title="Quotation Requests" description="Detailed briefs and professionals' quotes, in one place.">
      <section aria-labelledby="quotes-locked-heading" className="mx-auto max-w-xl rounded-lg border border-primary/30 bg-primary/5 p-8 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary"><Lock className="h-6 w-6" aria-hidden="true" /></span>
        <ProTag className="mt-4" />
        <h2 id="quotes-locked-heading" className="mt-3 text-xl font-semibold">Quotations are for Pro clients</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{isClient ? "Upgrade to Pro to send a detailed brief and receive quotes from professionals." : "Switch to your Professional role to browse briefs and send quotes without a subscription."}</p>
        {isClient && <Button asChild className="mt-6"><Link to="/upgrade">View Pro options</Link></Button>}
      </section>
    </AppLayout>
  );
  return (
    <AppLayout eyebrow="Quotations" title="Quotation Requests" description={isClient ? "Send a detailed brief, then read and answer professionals' quotes in one place." : viewOnly ? "Clients' open briefs, as professionals see them." : "Read clients' briefs and respond with your approach and your quote."} aside={isClient ? <RequestQuotationButton variant="default" /> : undefined}>
      {isLoading ? <LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading quotation requests" />
        : error ? <p role="alert" className="text-sm text-destructive">Quotation requests could not be loaded. Please refresh.</p>
        : requestId ? (selected ? <QuoteDetail request={selected} workerParam={params.get("worker")} interested={params.get("interested") === "1"} onBack={() => location.state?.fromQuotationList ? navigate(-1) : update({ request: null, worker: null, interested: null })} onPickWorker={w => update({ worker: w })} />
          : <div className="space-y-4"><p role="alert" className="text-sm text-destructive">This quotation request could not be found.</p><Button variant="outline" onClick={() => update({ request: null, worker: null })}>All quotation requests</Button></div>)
        : isClient ? <ClientQuotationList key={location.key} requests={all} /> : <>
          <Tabs value={show} onValueChange={v => update({ show: v })}>
            <TabsList aria-label="Professional quotation sections" className="grid h-auto w-full grid-cols-3">
              {(["open", "sent", "history"] as const).map(key =>
                <TabsTrigger key={key} value={key} className="flex-wrap gap-1 whitespace-normal px-1 py-2 text-xs sm:text-sm">
                  {labels[key]} ({groups[key].length})
                </TabsTrigger>)}
            </TabsList>
          </Tabs>
          {show === "open" && hidden.length > 0 && <Button variant="ghost" size="sm" className="mt-3" onClick={() => void restore()}>Restore {hidden.length} hidden requests</Button>}
          {!groups[show].length ? <p className={cn(emptyBox, "mt-6")}>{empty[show]}</p>
            : <ul className="mt-5 space-y-4">{groups[show].map(({ request: r, thread }) => {
              const band = priceBandByKey(r.budget_band);
              const outcome = thread?.offer_status === "accepted" ? "Confirmed" : thread?.offer_status === "rejected" ? "Declined" : r.status === "closed" ? "Request closed" : "Awaiting review";
              return <li key={r.id} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-primary/40 bg-card p-4 sm:p-5">
                <div className="min-w-0 flex-1 basis-64">
                  <h2 className="break-words text-lg font-semibold">{r.title}</h2>
                  <p className="mt-1 line-clamp-2 break-words text-sm text-muted-foreground">{r.brief}</p>
                  <p className="mt-2 text-xs text-muted-foreground">{[r.client_name, r.category, band && priceBandLabel(band), timeline(r)].filter(Boolean).join(" · ")}</p>
                  {show !== "open" && <p className="mt-2 flex flex-wrap items-center gap-2 text-sm"><Badge variant="outline">{outcome}</Badge>{thread?.offer_amount != null && <strong>{money(thread.offer_amount)}</strong>}</p>}
                </div>
                <Button variant={show === "open" ? "default" : "outline"} onClick={() => update({ request: r.id, show, interested: show === "open" && !viewOnly ? "1" : null })}>
                  {show === "open" ? (viewOnly ? "View brief" : "View brief & quote") : thread?.offer_id ? "View my quote" : "View conversation"}
                </Button>
              </li>;
            })}</ul>}
        </>}
    </AppLayout>
  );
};
export default Quotes;
