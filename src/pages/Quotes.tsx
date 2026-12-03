import { useEffect, useState } from "react";
import { ProTag } from "@/components/ProTag";
import type { FormEvent, ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, ExternalLink, LoaderCircle, Lock, MessageSquare, Send, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { useNotifications } from "@/hooks/use-notifications";
import { quoteCenterKey, useQuoteCenter } from "@/hooks/use-quotes";
import { toast } from "@/hooks/use-toast";
import { money } from "@/lib/currency";
import { postedAgo } from "@/lib/explorer";
import { QUOTE_LIMITS, canUseQuotations, parseQuoteAmount, type QuoteRequest } from "@/lib/quotes";
import { priceBandByKey, priceBandLabel } from "@/lib/tasks";
import { AppLayout } from "@/components/app/AppLayout";
import { UserAvatar } from "@/components/app/UserAvatar";
import { RequestQuotationButton } from "@/components/tasks/RequestQuotationButton";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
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
  const [amount, setAmount] = useState("");
  const [formError, setFormError] = useState("");
  const key = ["quote-messages", request.id, workerId];
  const messages = useQuery({
    queryKey: key, refetchInterval: 10_000,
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
    onSuccess: async () => { setBody(""); setAmount(""); await Promise.all([queryClient.invalidateQueries({ queryKey: key }), queryClient.invalidateQueries({ queryKey: quoteCenterKey(user?.id) })]); },
    onError: (e: Error) => setFormError(e.message),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const text = body.trim();
    if (!text) { setFormError("Write a message first."); return; }
    const parsed = asWorker ? parseQuoteAmount(amount) : { ok: true as const, amount: null };
    if (!parsed.ok) { setFormError("Enter your quote as a positive USD amount, such as 1500 or 1500.50."); return; }
    setFormError(""); send.mutate({ body: text, amount: parsed.amount });
  };
  const list = messages.data ?? [];
  return (
    <div className="rounded-lg border border-border bg-card">
      <div className="max-h-[28rem] space-y-4 overflow-y-auto p-5" aria-live="polite">
        {messages.isLoading ? <LoaderCircle className="h-5 w-5 animate-spin text-primary" aria-label="Loading messages" />
          : messages.isError ? <p role="alert" className="text-sm text-destructive">Messages could not be loaded. Please refresh.</p>
          : !list.length ? <p className="text-sm text-muted-foreground">{asWorker ? "No messages yet. Send your response and, if you like, your quote. The client is notified." : "No messages yet."}</p>
          : list.map(m => { const mine = m.sender_id === user?.id; return (
            <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[85%] rounded-lg border p-3", mine ? "border-primary/30 bg-primary/10" : "border-border bg-background")}>
                <p className="text-xs font-medium text-muted-foreground">{mine ? "You" : m.sender_name} · <time dateTime={m.created_at}>{dateTime(m.created_at)}</time></p>
                {m.quoted_amount != null && <p className="mt-2 text-base font-semibold text-primary">Quote: {money(Number(m.quoted_amount))}</p>}
                <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6">{m.body}</p>
              </div>
            </div>); })}
      </div>
      {request.status === "open" ? (
        <form className="space-y-3 border-t border-border p-5" onSubmit={submit} noValidate>
          <div className="space-y-2"><Label htmlFor="quote-message">{asWorker ? "Your response" : "Your reply"}</Label><Textarea id="quote-message" rows={3} maxLength={QUOTE_LIMITS.messageMax} value={body} onChange={e => setBody(e.target.value)} placeholder={asWorker ? "How you would approach this, your timeline and any questions." : "Answer questions or ask for more detail."} /></div>
          <div className="flex flex-wrap items-end justify-between gap-3">
            {asWorker ? <div className="w-full space-y-2 sm:w-56"><Label htmlFor="quote-amount">Your quote in USD (optional)</Label><CurrencyInput id="quote-amount" min="0" placeholder="0.00" value={amount} onChange={e => setAmount(e.target.value)} /></div> : <span />}
            <Button type="submit" disabled={send.isPending}>{send.isPending ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Send aria-hidden="true" />}{send.isPending ? "Sending…" : "Send"}</Button>
          </div>
          {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
        </form>
      ) : <p className="border-t border-border p-5 text-sm text-muted-foreground">This quotation request is closed. The conversation is kept for reference.</p>}
    </div>
  );
}

function QuoteDetail({ request, workerParam, onBack, onPickWorker }: { request: QuoteRequest; workerParam: string | null; onBack: () => void; onPickWorker: (workerId: string | null) => void }) {
  const { user, role } = useAuth();
  const queryClient = useQueryClient();
  const band = priceBandByKey(request.budget_band);
  const close = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc("close_quote_request", { _quote_id: request.id }); if (error) throw error; },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: quoteCenterKey(user?.id) }); toast({ title: "Quotation request closed", description: "Workers can no longer respond. Your conversations are kept." }); },
    onError: (e: Error) => toast({ variant: "destructive", title: "Could not close this request", description: e.message }),
  });
  const Section = ({ title, children }: { title: string; children: ReactNode }) => <div><h3 className="text-sm font-semibold">{title}</h3><div className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">{children}</div></div>;
  const activeThread = request.mine ? request.threads.find(t => t.worker_id === workerParam) : undefined;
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
              <AlertDialogHeader><AlertDialogTitle>Close this quotation request?</AlertDialogTitle><AlertDialogDescription>Workers will no longer be able to respond and it leaves Home. Your conversations are kept. This cannot be undone.</AlertDialogDescription></AlertDialogHeader>
              <AlertDialogFooter><AlertDialogCancel>Keep it open</AlertDialogCancel><AlertDialogAction onClick={() => close.mutate()}>Close request</AlertDialogAction></AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </article>

      <section aria-labelledby="quote-responses-heading" className="space-y-4">
        <h2 id="quote-responses-heading" className="inline-flex items-center gap-2 text-xl font-semibold"><MessageSquare className="h-5 w-5 text-primary" aria-hidden="true" />{request.mine ? `Responses (${request.threads.length})` : "Your conversation with the client"}</h2>
        {request.mine ? (
          !request.threads.length ? <p className={emptyBox}>No responses yet. When a worker responds you get a notification, and the conversation appears here.</p> : <>
            <ul className="grid gap-3 sm:grid-cols-2">
              {request.threads.map(t => (
                <li key={t.worker_id} className={cn("rounded-lg border bg-card p-4", activeThread?.worker_id === t.worker_id ? "border-primary" : "border-border")}>
                  <div className="flex items-center gap-3"><UserAvatar name={t.worker_name} path={t.worker_avatar_url} className="h-10 w-10" /><div className="min-w-0"><p className="truncate text-sm font-semibold">{t.worker_name}</p><p className="text-xs text-muted-foreground">{t.message_count} {t.message_count === 1 ? "message" : "messages"} · {dateTime(t.last_message_at)}</p></div></div>
                  <p className="mt-3 text-sm">{t.latest_amount != null ? <>Latest quote: <strong className="text-primary">{money(Number(t.latest_amount))}</strong></> : <span className="text-muted-foreground">No quote amount yet</span>}</p>
                  <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" onClick={() => onPickWorker(t.worker_id)}>Open conversation</Button><Button size="sm" variant="outline" asChild><Link to={`/workers/${t.worker_id}`}>View profile</Link></Button></div>
                </li>))}
            </ul>
            {activeThread && <div className="space-y-3"><h3 className="text-base font-semibold">Conversation with {activeThread.worker_name}</h3><QuoteConversation key={activeThread.worker_id} request={request} workerId={activeThread.worker_id} asWorker={false} /></div>}
          </>
        ) : canRespond ? <QuoteConversation request={request} workerId={user!.id} asWorker />
          : <p className={emptyBox}>Only workers can respond to a quotation request. Switch to your Worker role from the account menu to respond.</p>}
      </section>
    </div>
  );
}

/** Quotations: Pro members only. Clients manage their requests and read responses; workers browse open requests and respond. */
const Quotes = () => {
  const { role, profile } = useAuth();
  const [params, setParams] = useSearchParams();
  const { data, isLoading, error } = useQuoteCenter();
  const isClient = role === "client";
  const requestId = params.get("request");
  const show = params.get("show") === "mine" || params.get("show") === "all" ? params.get("show") : isClient ? "mine" : "all";
  const update = (changes: Record<string, string | null>) => setParams(prev => { const next = new URLSearchParams(prev); for (const [k, v] of Object.entries(changes)) { if (v) next.set(k, v); else next.delete(k); } return next; });
  const all = data ?? [];
  const selected = requestId ? all.find(r => r.id === requestId) : undefined;
  const involved = (r: QuoteRequest) => r.mine || r.threads.length > 0;
  const shown = show === "mine" ? all.filter(involved) : all.filter(r => r.status === "open");
  if (!canUseQuotations(profile?.plan)) return (
    <AppLayout eyebrow="Quotations" title="Quotation Requests" description="Detailed briefs and workers' quotes, in one place.">
      <section aria-labelledby="quotes-locked-heading" className="mx-auto max-w-xl rounded-lg border border-primary/30 bg-primary/5 p-8 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary"><Lock className="h-6 w-6" aria-hidden="true" /></span>
        <ProTag className="mt-4" />
        <h2 id="quotes-locked-heading" className="mt-3 text-xl font-semibold">Quotations are for Pro members</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{isClient ? "Upgrade to Pro to send a detailed brief and receive quotes from workers." : "Quotation requests open to workers on Pro. Worker Pro is not available yet, so there is nothing to do here for now."}</p>
        {isClient && <Button asChild className="mt-6"><Link to="/settings#plan">View Pro options</Link></Button>}
      </section>
    </AppLayout>
  );
  return (
    <AppLayout eyebrow="Quotations" title="Quotation Requests" description={isClient ? "Send a detailed brief, then read and answer workers' quotes in one place." : "Read clients' briefs and respond with your approach and your quote."} aside={isClient ? <RequestQuotationButton variant="default" /> : undefined}>
      {isLoading ? <LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading quotation requests" />
        : error ? <p role="alert" className="text-sm text-destructive">Quotation requests could not be loaded. Please refresh.</p>
        : requestId ? (selected ? <QuoteDetail request={selected} workerParam={params.get("worker")} onBack={() => update({ request: null, worker: null })} onPickWorker={w => update({ worker: w })} />
          : <div className="space-y-4"><p role="alert" className="text-sm text-destructive">This quotation request could not be found.</p><Button variant="outline" onClick={() => update({ request: null, worker: null })}>All quotation requests</Button></div>)
        : <>
          <Tabs value={show ?? "all"} onValueChange={v => update({ show: v })}>
            <TabsList className="h-auto flex-wrap"><TabsTrigger value="mine">{isClient ? "My requests" : "My conversations"}</TabsTrigger><TabsTrigger value="all">All open requests</TabsTrigger></TabsList>
          </Tabs>
          {!shown.length ? <p className={cn(emptyBox, "mt-6")}>{show === "mine" ? (isClient ? "You haven't requested a quotation yet. Use Request Quotation to send your first brief." : "You haven't responded to a quotation request yet.") : "No open quotation requests right now."}</p>
            : <ul className="mt-6 grid gap-4 lg:grid-cols-2">{shown.map(r => { const band = priceBandByKey(r.budget_band); return (
              <li key={r.id}>
                <button type="button" onClick={() => update({ request: r.id, worker: null })} className={cn("flex h-full w-full flex-col rounded-lg border bg-card p-5 text-left transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", r.featured ? "border-2 border-primary/50 bg-primary/5" : "border-border")}>
                  <div className="flex w-full items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3"><UserAvatar name={r.client_name} path={r.client_avatar_url} className="h-10 w-10" /><div className="min-w-0"><p className="truncate text-sm font-semibold">{r.mine ? "You" : r.client_name}</p><p className="text-xs text-muted-foreground">{postedAgo(r.created_at)}</p></div></div>
                    <div className="flex flex-wrap justify-end gap-2">{r.featured && <FeaturedBadge />}{r.status === "closed" && <Badge variant="secondary">Closed</Badge>}</div>
                  </div>
                  <h2 className="mt-4 break-words text-lg font-semibold">{r.title}</h2>
                  <p className="mt-2 line-clamp-3 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">{r.brief}</p>
                  <div className="mt-4 flex flex-wrap gap-2"><Badge variant="secondary">{r.category}</Badge>{band && <Badge variant="outline">{priceBandLabel(band)}</Badge>}<Badge variant="outline" className="gap-1"><CalendarDays className="h-3 w-3" aria-hidden="true" />{timeline(r)}</Badge></div>
                  <p className="mt-4 border-t border-border pt-3 text-sm font-medium">{r.mine ? `${r.threads.length} ${r.threads.length === 1 ? "response" : "responses"}` : r.threads.length ? "You responded · open conversation" : isClient ? "View brief" : "View brief and respond"}</p>
                </button>
              </li>); })}</ul>}
        </>}
    </AppLayout>
  );
};
export default Quotes;
