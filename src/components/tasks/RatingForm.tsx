import { useState } from "react";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { emptyFactorScores, factorAverage, ratingLabelsFor, validFactorScores } from '@/lib/ratings';

/** Five star rows; `ratedBy="worker"` shows the client labels, a client rating a worker sees the work factors. */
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
      <div className="space-y-3">{ratingLabelsFor(ratedBy).map(factor => <div key={factor.key} className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">{factor.label}</p><div className="flex shrink-0 gap-1" role="radiogroup" aria-label={factor.label}>
          {[1, 2, 3, 4, 5].map(n => <Button key={n} type="button" size="icon" variant="ghost" className="h-8 w-8" role="radio" aria-checked={scores[factor.key] === n} aria-label={`${factor.label}: ${n} stars`} onClick={() => setScores(old => ({ ...old, [factor.key]: n }))}>
            <Star className={`h-5 w-5 ${n <= scores[factor.key] ? 'fill-primary text-primary' : 'text-muted-foreground'}`} />
          </Button>)}
        </div>
      </div>)}</div>
      <Textarea rows={2} maxLength={1000} placeholder="Optional comment" value={comment} onChange={(e) => setComment(e.target.value)} />
      <Button size="sm" onClick={() => void save()} disabled={!validFactorScores(scores) || saving}>{saving ? "Saving…" : "Submit rating"}</Button>
    </div>
  );
};
