import { LoaderCircle, Plus, Sparkles } from "lucide-react";

/** One-click keyword chips under a search or tag box. `add` shows a plus, for boxes that collect tags. */
export function AiSuggestionChips({ suggestions, loading = false, onPick, add = false, label = "Suggested keywords", className = "" }: { suggestions: string[]; loading?: boolean; onPick: (word: string) => void; add?: boolean; label?: string; className?: string }) {
  if (!suggestions.length && !loading) return null;
  return <div role="group" aria-label={label} aria-busy={loading} className={`flex flex-wrap items-center gap-2 ${className}`}>
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      {loading ? <LoaderCircle className="h-3 w-3 animate-spin" aria-hidden="true" /> : <Sparkles className="h-3 w-3 text-primary" aria-hidden="true" />}
      {loading && !suggestions.length ? "Finding suggestions…" : "Suggested:"}
    </span>
    {suggestions.map(word => <button key={word} type="button" onClick={() => onPick(word)} aria-label={add ? `Add ${word}` : `Search for ${word}`} className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{add && <Plus className="h-3 w-3" aria-hidden="true" />}{word}</button>)}
  </div>;
}
