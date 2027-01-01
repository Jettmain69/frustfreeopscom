import { Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/auth-context";
import { LoaderCircle } from "lucide-react";
import { WorkerCard, useWorkerDirectory } from "@/components/app/WorkerCard";
import { AppLayout } from "@/components/app/AppLayout";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { TASK_CATEGORIES } from "@/lib/tasks";
import { useAiSuggestions } from "@/hooks/use-ai-suggestions";
import { AiSuggestionChips } from "@/components/app/AiSuggestionChips";

const Workers = () => {
  const { role, teamRole } = useAuth();
  const [params, setParams] = useSearchParams();
  const sort = params.get("sort") === "completed" ? "completed" : "rating";
  const q = params.get("q") ?? "";
  const category = params.get("category") ?? "all";
  const minRating = params.get("min") ?? "0";
  const setParam = (key: string, value: string, empty: string) => { const next = new URLSearchParams(params); if (!value || value === empty) next.delete(key); else next.set(key, value); setParams(next, { replace: true }); };
  const { data, isLoading, error } = useWorkerDirectory(sort);
  const ai = useAiSuggestions("worker_search", q);
  const term = q.trim().toLowerCase();
  const shown = (data ?? []).filter(w => {
    const tags = [...(w.work_categories ?? []), ...(w.skills ?? [])];
    if (category !== "all" && !tags.some(t => t.toLowerCase() === category.toLowerCase())) return false;
    if (Number(w.rating_avg) < Number(minRating)) return false;
    return !term || [w.name, w.bio ?? "", ...tags].some(v => v.toLowerCase().includes(term));
  });
  // Workers do not browse other workers (owner, 6 Dec 2026); staff keep the directory.
  if (!teamRole) return <Navigate to={role === "worker" ? "/home" : "/dashboard"} replace />;
  return (
    <AppLayout eyebrow="Directory" title="Professionals" description="Browse professional profiles, ratings and completed tasks.">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Input className="min-w-56 flex-1" type="search" placeholder="Search name, category or skill" aria-label="Search professionals" value={q} onChange={e => setParam("q", e.target.value, "")} />
        <Select value={category} onValueChange={v => setParam("category", v, "all")}>
          <SelectTrigger className="w-48" aria-label="Filter by category"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All categories</SelectItem>{TASK_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={minRating} onValueChange={v => setParam("min", v, "0")}>
          <SelectTrigger className="w-40" aria-label="Minimum rating"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="0">Any rating</SelectItem>{["3", "4", "4.2", "4.5"].map(r => <SelectItem key={r} value={r}>{r}+ stars</SelectItem>)}</SelectContent>
        </Select>
        <Select value={sort} onValueChange={v => setParam("sort", v, "rating")}>
          <SelectTrigger className="w-48" aria-label="Sort professionals"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="rating">Rating</SelectItem><SelectItem value="completed">Tasks completed</SelectItem></SelectContent>
        </Select>
      </div>
      <AiSuggestionChips className="-mt-2 mb-5" suggestions={ai.suggestions} loading={ai.loading} onPick={word => setParam("q", word, "")} />
      {isLoading ? <LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading professionals" />
        : error ? <p role="alert" className="text-sm text-destructive">Professionals could not be loaded. Please refresh.</p>
        : !data?.length ? <p className="text-sm text-muted-foreground">No professionals yet.</p>
        : !shown.length ? <p className="text-sm text-muted-foreground">No professionals match these filters.</p>
        : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{shown.map(w => <WorkerCard key={w.user_id} worker={w} />)}</div>}
    </AppLayout>
  );
};
export default Workers;
