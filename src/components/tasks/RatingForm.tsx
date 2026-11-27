import { useState } from "react";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

type Props = { taskId: string; raterId: string; rateeId: string; rateeLabel: string; onDone: () => void };

export const RatingForm = ({ taskId, raterId, rateeId, rateeLabel, onDone }: Props) => {
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (score < 1 || score > 5) return;
    setSaving(true);
    const { error } = await supabase.from("ratings").insert({
      task_id: taskId, rater_id: raterId, ratee_id: rateeId, score,
      comment: comment.trim().slice(0, 1000) || null,
    });
    setSaving(false);
    if (error) {
      toast({ variant: "destructive", title: "Rating could not be saved" });
      return;
    }
    toast({ title: "Thanks for your rating" });
    onDone();
  };

  return (
    <div className="mt-3 space-y-3 rounded-md border border-border bg-muted/30 p-4">
      <p className="text-sm font-medium">Rate {rateeLabel}</p>
      <div className="flex gap-1" role="radiogroup" aria-label="Star rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={score === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setScore(n)}>
            <Star className={`h-6 w-6 ${n <= score ? "fill-primary text-primary" : "text-muted-foreground"}`} />
          </button>
        ))}
      </div>
      <Textarea rows={2} maxLength={1000} placeholder="Optional comment" value={comment} onChange={(e) => setComment(e.target.value)} />
      <Button size="sm" onClick={() => void save()} disabled={score === 0 || saving}>{saving ? "Saving…" : "Submit rating"}</Button>
    </div>
  );
};
