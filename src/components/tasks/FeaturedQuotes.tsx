import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, EyeOff, Sparkles } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { useHiddenQuotes, useQuoteCenter } from "@/hooks/use-quotes";
import { toast } from "@/hooks/use-toast";
import { payoutPopup, usePayoutGate } from "@/hooks/use-payout-gate";
import { ToastAction } from "@/components/ui/toast";
import { featuredForHome, quoteStatusLabel } from "@/lib/quotes";
import { postedAgo } from "@/lib/explorer";
import { priceBandByKey, priceBandLabel } from "@/lib/tasks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/app/UserAvatar";

/** Home: Pro clients' open quotation requests, highlighted above the task rows. Workers get "I am interested" to send a quote. Shows nothing when there are none. */
export function FeaturedQuotes() {
  const { role } = useAuth();
  const { verified } = usePayoutGate();
  const { data } = useQuoteCenter();
  const { hiddenIds, hide, restore } = useHiddenQuotes();
  const featured = featuredForHome(data ?? []).filter(r => !hiddenIds.has(r.id)).slice(0, 6);
  const notInterested = async (id: string, title: string) => {
    if (!await hide(id)) { toast({ variant: "destructive", title: "Could not hide this request" }); return; }
    toast({ title: "Request hidden", description: `"${title}" won't show in your lists.`, action: <ToastAction altText="Undo hiding this request" onClick={() => void restore(id)}>Undo</ToastAction> });
  };
  if (!featured.length) return null;
  return (
    <section className="mb-8" aria-labelledby="featured-quotes-heading">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="featured-quotes-heading" className="inline-flex items-center gap-2 text-lg font-semibold"><Sparkles className="h-5 w-5 text-primary" aria-hidden="true" />Featured quotation requests</h2>
        <Link to="/quotes" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">All quotation requests<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {featured.map(r => { const band = priceBandByKey(r.budget_band); const mine = r.threads[0]; const canQuote = role === "worker" && !r.mine; return (
          <li key={r.id}>
            <article className="flex h-full flex-col rounded-lg border-2 border-primary/50 bg-primary/5 p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3"><UserAvatar name={r.client_name} path={r.client_avatar_url} className="h-10 w-10" /><div className="min-w-0"><p className="truncate text-sm font-semibold">{r.mine ? "You" : r.client_name}</p><p className="text-xs text-muted-foreground">{postedAgo(r.created_at)}</p></div></div>
                <Badge className="shrink-0 gap-1"><Sparkles className="h-3 w-3" aria-hidden="true" />Featured</Badge>
              </div>
              <h3 className="mt-4 break-words text-lg font-semibold"><Link to={`/quotes?request=${r.id}`} className="hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{r.title}</Link></h3>
              <p className="mt-2 line-clamp-3 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">{r.brief}</p>
              <div className="mt-4 flex flex-wrap gap-2"><Badge variant="secondary">{r.category}</Badge>{band && <Badge variant="outline">{priceBandLabel(band)}</Badge>}</div>
              <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                {canQuote && !mine && <Button size="sm" asChild><Link to={verified ? `/quotes?request=${r.id}&interested=1` : "/payout-setup"} onClick={() => { if (!verified) payoutPopup(); }}><CheckCircle2 aria-hidden="true" />I am interested</Link></Button>}
                {canQuote && !mine && <Button size="sm" variant="ghost" onClick={() => void notInterested(r.id, r.title)}><EyeOff aria-hidden="true" />Not Interested</Button>}
                {canQuote && mine && <p className="text-sm font-medium text-muted-foreground">{quoteStatusLabel(mine)}</p>}
                <Button size="sm" variant="outline" asChild><Link to={`/quotes?request=${r.id}`}>{r.mine ? `View quotes (${r.threads.length})` : canQuote && mine ? "Open your quote" : "View brief"}</Link></Button>
              </div>
            </article>
          </li>); })}
      </ul>
    </section>
  );
}
