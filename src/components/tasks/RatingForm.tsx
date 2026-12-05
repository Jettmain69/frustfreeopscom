import { useState } from "react";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { CLIENT_RATING_QUESTIONS, emptyFactorScores, factorAverage, RATING_FACTORS, validFactorScores } from '@/lib/ratings';

/** `ratedBy="worker"` asks the five client questions; a client rating a worker scores the five work factors. */
type Props = { taskId: string; raterId: string; rateeId: string; rateeLabel: string; ratedBy?: 'client' | 'worker'; onDone: () => void };

export const RatingForm = ({ taskId, raterId, rateeId, rateeLabel, ratedBy = 'client', onDone }: Props) => {
  const [scores, setScores] = useState({ ...emptyFactorScores });
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!validFactorScores(scores)) return;
    setSaving(true);
    const { error } = await supabase.from("ratings").insert({
      task_id: taskId, rater_id: raterId, ratee_id: rateeId, score: Math.round(factorAverage(scores)), ...scores,
      comment: comment.trim().slice(0, 1000) || null,
    });
    setSaving(false);
    if (error) {
      toast({ variant: "destructive", title: "Rating could not be saved" });
      return;
    }
    toast({ title: "Rating saved", description: "Thank you. Your rating now appears on their profile." });
    onDone();
  };

  return (
    <div className="mt-3 space-y-3 rounded-md border border-border bg-muted/30 p-4">
      <p className="text-sm font-medium">Rate {rateeLabel}</p>
      {ratedBy === 'worker' ? <ol className="space-y-5">{CLIENT_RATING_QUESTIONS.map((q, i) => <li key={q.key}>
        <p id={`rating-${q.key}`} className="text-sm font-medium">{i + 1}. {q.question}</p>
        <div className="mt-2 grid gap-1.5" role="radiogroup" aria-labelledby={`rating-${q.key}`}>
          {[5, 4, 3, 2, 1].map(n => <button key={n} type="button" role="radio" aria-checked={scores[q.key] === n} onClick={() => setScores(old => ({ ...old, [q.key]: n }))} className={`flex items-center gap-3 rounded-md border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${scores[q.key] === n ? 'border-primary bg-primary/10 text-foreground' : 'border-border bg-background text-muted-foreground hover:border-primary/50'}`}>
            <span className="flex w-24 shrink-0 gap-0.5" aria-hidden="true">{[1, 2, 3, 4, 5].map(s => <Star key={s} className={`h-4 w-4 ${s <= n ? 'fill-primary text-primary' : 'text-transparent'}`} />)}</span>
            <span><span className="sr-only">{n} stars: </span>{q.scale[n - 1]}</span>
          </button>)}
        </div>
      </li>)}</ol> : <div className="space-y-3">{RATING_FACTORS.map(factor => <div key={factor.key} className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">{factor.label}</p><div className="flex shrink-0 gap-1" role="radiogroup" aria-label={factor.label}>
          {[1, 2, 3, 4, 5].map(n => <Button key={n} type="button" size="icon" variant="ghost" className="h-8 w-8" role="radio" aria-checked={scores[factor.key] === n} aria-label={`${factor.label}: ${n} stars`} onClick={() => setScores(old => ({ ...old, [factor.key]: n }))}>
            <Star className={`h-5 w-5 ${n <= scores[factor.key] ? 'fill-primary text-primary' : 'text-muted-foreground'}`} />
          </Button>)}
        </div>
      </div>)}</div>}
      <Textarea rows={2} maxLength={1000} placeholder="Optional comment" value={comment} onChange={(e) => setComment(e.target.value)} />
      <Button size="sm" onClick={() => void save()} disabled={!validFactorScores(scores) || saving}>{saving ? "Saving…" : "Submit rating"}</Button>
    </div>
  );
};
