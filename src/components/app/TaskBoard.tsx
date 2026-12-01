import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { CalendarDays, LoaderCircle, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { money } from "@/lib/currency";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TASK_CATEGORIES } from "@/lib/tasks";
import { useSearchParams } from "react-router-dom";

export const matchesTaskSearch = (t: { title: string; category: string; tags?: string[] | null }, q: string, category: string) => {
  const term = q.trim().toLowerCase();
  if (category !== "all" && t.category !== category) return false;
  return !term || [t.title, t.category, ...(t.tags ?? [])].some(v => v.toLowerCase().includes(term));
};

type BoardTask = { id: string; title: string; category: string; price: number; deadline: string | null; created_at: string; tags: string[] | null };

const fmt = (v: string | null) => v ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(v)) : "No deadline";

export function TaskBoard({ fast }: { fast?: boolean }) {
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["open-task-board", !!fast],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("open_task_board", { _fast: !!fast });
      if (error) throw error;
      return data as unknown as BoardTask[];
    },
    refetchInterval: 60_000,
  });
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const category = params.get("category") ?? "all";
  const setParam = (key: string, value: string, empty: string) => { const next = new URLSearchParams(params); if (!value || value === empty) next.delete(key); else next.set(key, value); setParams(next, { replace: true }); };
  const controls = <div className="mb-4 flex flex-wrap gap-3">
    <Input className="min-w-56 flex-1" type="search" placeholder="Search title, category or tags" aria-label="Search tasks" value={q} onChange={e => setParam("q", e.target.value, "")} />
    <Select value={category} onValueChange={v => setParam("category", v, "all")}><SelectTrigger className="w-52" aria-label="Filter tasks by category"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All categories</SelectItem>{TASK_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>
    <Button variant="outline" disabled={isFetching} onClick={() => void refetch()}><RefreshCw className={isFetching ? "h-4 w-4 animate-spin" : "h-4 w-4"} aria-hidden="true" />{isFetching ? "Refreshing…" : "Refresh"}</Button>
  </div>;
  const shown = (data ?? []).filter(t => matchesTaskSearch(t, q, category));
  if (isLoading) return <LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading tasks" />;
  if (error) return <>{controls}<p role="alert" className="text-sm text-destructive">Tasks could not be loaded. Please refresh.</p></>;
  if (!data?.length) return <>{controls}<p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{fast ? "No urgent tasks are open right now." : "No open tasks right now."}</p></>;
  if (!shown.length) return <>{controls}<p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No tasks match your search.</p></>;
  return (<>{controls}
    <div className="overflow-hidden rounded-lg border border-border">
      <div className="hidden grid-cols-[1fr_10rem_8rem_12rem] gap-4 border-b border-border bg-muted/40 px-4 py-3 text-xs font-semibold uppercase text-muted-foreground md:grid">
        <span>Title</span><span>Category</span><span>Price</span><span>Deadline</span>
      </div>
      <ul>
        {shown.map(t => (
          <li key={t.id} className="grid gap-2 border-b border-border px-4 py-4 last:border-0 md:grid-cols-[1fr_10rem_8rem_12rem] md:items-center md:gap-4">
            <span className="font-medium">{t.title}</span>
            <span><Badge variant="outline">{t.category}</Badge></span>
            <span className="font-semibold text-primary">{money(t.price)}</span>
            <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground"><CalendarDays className="h-4 w-4" aria-hidden="true" />{fmt(t.deadline)}</span>
          </li>
        ))}
      </ul>
      <div className="border-t border-border bg-muted/20 px-4 py-3 text-right"><Button asChild size="sm" variant="outline"><Link to="/dashboard">Open My Workspace to take action</Link></Button></div>
    </div></>
  );
}
