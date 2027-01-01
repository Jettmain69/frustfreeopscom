import { useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UserAvatar } from "@/components/app/UserAvatar";
import { supabase } from "@/integrations/supabase/client";
import { money } from "@/lib/currency";
import type { QuoteRequest, QuoteThread } from "@/lib/quotes";

const sections = { review: "Needs review", waiting: "Awaiting quotes", history: "History" } as const;
type Section = keyof typeof sections;
const sectionKeys = Object.keys(sections) as Section[];

function sectionFor(request: QuoteRequest): Section {
  if (request.status === "closed" || request.threads.some(t => t.offer_status === "accepted")) return "history";
  return request.threads.some(t => t.offer_status === "pending") ? "review" : "waiting";
}

function WorkerSummary({ thread }: { thread: QuoteThread }) {
  const { data } = useQuery({
    queryKey: ["worker-profile", thread.worker_id],
    staleTime: 60000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("worker_public_profile", { _worker_id: thread.worker_id });
      if (error) throw error;
      return data as unknown as { skills?: string[]; work_categories?: string[]; rating_avg?: number };
    },
  });
  const specialty = data?.work_categories?.[0] || data?.skills?.[0];
  return <div className="flex min-w-0 items-center gap-3">
    <UserAvatar name={thread.worker_name} path={thread.worker_avatar_url} className="h-9 w-9 shrink-0" />
    <div className="min-w-0"><p className="break-words font-semibold">{thread.worker_name}</p>
      <p className="text-xs text-muted-foreground">{[specialty, data && (Number(data.rating_avg) > 0 ? '★ ' + Number(data.rating_avg).toFixed(1) : 'New')].filter(Boolean).join(" · ")}</p>
    </div>
  </div>;
}

export function ClientQuotationList({ requests }: { requests: QuoteRequest[] }) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const storageKey = "quotation-return:" + location.key;
  const [origin] = useState(() => sessionStorage.getItem(storageKey)?.split("|") ?? []);
  const restored = useRef(false);
  const mine = requests.filter(r => r.mine);
  const groups = { review: mine.filter(r => sectionFor(r) === "review"), waiting: mine.filter(r => sectionFor(r) === "waiting"), history: mine.filter(r => sectionFor(r) === "history") };
  const card = params.get("card");
  const originRequest = mine.find(r => r.id === origin[0]);
  const chosen = sectionKeys.find(k => k === params.get("section"));
  const section = originRequest ? sectionFor(originRequest) : chosen ?? sectionKeys.find(k => groups[k].length) ?? "review";
  const returnIndex = originRequest?.threads.filter(t => t.offer_id).findIndex(t =>
    origin[1] === "profile-" + originRequest.id + "-" + t.worker_id ||
    origin[1] === "offer-" + originRequest.id + "-" + t.worker_id
  ) ?? -1;
  const more = params.get("more") === "1" || returnIndex >= 3;
  useLayoutEffect(() => {
    if (restored.current || !origin.length) return;
    const target = document.getElementById(origin[1]) ?? document.getElementById("project-" + origin[0]);
    if (!target) return;
    restored.current = true;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "center" });
    sessionStorage.removeItem(storageKey);
  }, [origin, section, storageKey]);
  function select(next: Section, project?: string, full = false) {
    const query = new URLSearchParams(params);
    query.set("section", next);
    if (project) query.set("card", project); else query.delete("card");
    if (full) query.set("more", "1"); else query.delete("more");
    setParams(query, { replace: true });
  }
  function remember(project: string, control: string) {
    sessionStorage.setItem(storageKey, [project, control].join("|"));
  }
  return <>
    <Tabs value={section} onValueChange={s => select(s as Section)}>
      <TabsList aria-label="Quotation sections" className="grid h-auto w-full grid-cols-3">
        {sectionKeys.map(s => <TabsTrigger key={s} value={s} className="flex-wrap gap-1 whitespace-normal px-1 py-2 text-xs sm:text-sm">{sections[s]} <span>({groups[s].length})</span></TabsTrigger>)}
      </TabsList>
    </Tabs>
    <div className="mt-5 space-y-4">
      {!groups[section].length && <p className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">{({ review: "No quotations need your review.", waiting: "No requests are waiting for quotes.", history: "Your closed requests will appear here." })[section]}</p>}
      {groups[section].map(r => {
        const offers = r.threads.filter(t => t.offer_id);
        const accepted = offers.find(t => t.offer_status === "accepted");
        const expanded = card === r.id;
        const detail = (worker?: string) => "/quotes?" + new URLSearchParams({ request: r.id, ...(worker ? { worker, detail: "offer" } : {}) });
        const actions = { state: { fromQuotationList: true } };
        return <article key={r.id} className="rounded-lg border border-primary/40 bg-card p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1 basis-60">
              <h2 className="break-words text-lg font-semibold"><Link id={"project-" + r.id} to={detail()} {...actions} onClick={() => remember(r.id, "project-" + r.id)}>{r.title}</Link></h2>
              <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{r.brief}</p>
              <p className="mt-2 text-xs text-muted-foreground">{r.category} · {offers.length} {offers.length === 1 ? "quotation" : "quotations"}{section === "history" && (accepted ? " · Quote accepted" : " · Closed without hire")}</p>
            </div>
            {accepted && <Button size="sm" asChild><Link id={"accepted-" + r.id} to={detail(accepted.worker_id)} {...actions} onClick={() => remember(r.id, "accepted-" + r.id)}>View accepted quote</Link></Button>}
            {offers.length > 0 ? <Button variant="outline" aria-expanded={expanded} onClick={() => select(section, expanded ? undefined : r.id)}>Review professionals <ChevronDown className={expanded ? "rotate-180" : ""} /></Button>
              : <Button variant="outline" asChild><Link id={"brief-" + r.id} to={detail()} {...actions} onClick={() => remember(r.id, "brief-" + r.id)}>View request</Link></Button>}
          </div>
          {expanded && <div className="mt-4 border-t">
            {(more ? offers : offers.slice(0, 3)).map(t => {
              const row = r.id + "-" + t.worker_id;
              return <div key={row} className="flex flex-wrap items-center gap-3 border-b py-3 text-sm">
                <div className="min-w-40 flex-1"><WorkerSummary thread={t} /></div>
                <div className="sm:px-3"><strong>{t.offer_amount != null && money(t.offer_amount)}</strong>{t.offer_status !== "pending" && <span className="ml-2 capitalize">{t.offer_status}</span>}</div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" asChild><Link id={"profile-" + row} to={'/workers/' + t.worker_id} onClick={() => remember(r.id, "profile-" + row)}>Review profile</Link></Button>
                  <Button size="sm" asChild><Link id={"offer-" + row} to={detail(t.worker_id)} {...actions} onClick={() => remember(r.id, "offer-" + row)}>View quotation</Link></Button>
                </div>
              </div>;
            })}
            {offers.length > 3 && <Button variant="ghost" className="mt-2 w-full" aria-expanded={more} onClick={() => select(section, r.id, !more)}>{more ? "Show fewer" : 'See more (' + (offers.length - 3) + ' more professionals)'}</Button>}
          </div>}
        </article>;
      })}
    </div>
  </>;
}
