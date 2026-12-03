import { Link } from "react-router-dom";
import { ArrowRight, Sparkles } from "lucide-react";
import { useQuoteCenter } from "@/hooks/use-quotes";
import { featuredForHome } from "@/lib/quotes";
import { postedAgo } from "@/lib/explorer";
import { priceBandByKey, priceBandLabel } from "@/lib/tasks";
import { Badge } from "@/components/ui/badge";
import { UserAvatar } from "@/components/app/UserAvatar";

/** Home: Pro clients' open quotation requests, highlighted above the task rows. Shows nothing when there are none. */
export function FeaturedQuotes() {
  const { data } = useQuoteCenter();
  const featured = featuredForHome(data ?? []).slice(0, 6);
  if (!featured.length) return null;
  return (
    <section className="mb-8" aria-labelledby="featured-quotes-heading">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="featured-quotes-heading" className="inline-flex items-center gap-2 text-lg font-semibold"><Sparkles className="h-5 w-5 text-primary" aria-hidden="true" />Featured quotation requests</h2>
        <Link to="/quotes" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">All quotation requests<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {featured.map(r => { const band = priceBandByKey(r.budget_band); return (
          <li key={r.id}>
            <Link to={`/quotes?request=${r.id}`} className="flex h-full flex-col rounded-lg border-2 border-primary/50 bg-primary/5 p-5 shadow-sm transition-colors hover:border-primary">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3"><UserAvatar name={r.client_name} path={r.client_avatar_url} className="h-10 w-10" /><div className="min-w-0"><p className="truncate text-sm font-semibold">{r.client_name}</p><p className="text-xs text-muted-foreground">{postedAgo(r.created_at)}</p></div></div>
                <Badge className="shrink-0 gap-1"><Sparkles className="h-3 w-3" aria-hidden="true" />Featured</Badge>
              </div>
              <h3 className="mt-4 break-words text-lg font-semibold">{r.title}</h3>
              <p className="mt-2 line-clamp-3 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">{r.brief}</p>
              <div className="mt-auto flex flex-wrap gap-2 pt-4"><Badge variant="secondary">{r.category}</Badge>{band && <Badge variant="outline">{priceBandLabel(band)}</Badge>}</div>
            </Link>
          </li>); })}
      </ul>
    </section>
  );
}
