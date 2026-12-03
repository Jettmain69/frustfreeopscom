import { useState } from "react";
import type { FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { FileText, LoaderCircle, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { toast } from "@/hooks/use-toast";
import { quoteCenterKey } from "@/hooks/use-quotes";
import { QUOTE_LIMITS, emptyQuoteForm, quoteIsFeaturedFor, quoteRequestSchema, type QuoteRequestForm } from "@/lib/quotes";
import { TASK_CATEGORIES } from "@/lib/tasks";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { PriceBandSelect } from "./PriceBandSelect";
import { TaskTagsInput } from "./TaskTagsInput";

/** Opens the detailed brief. It creates a quotation request (no price, no payment), not a task. */
export function RequestQuotationButton({ disabled, variant = "outline" }: { disabled?: boolean; variant?: "outline" | "default" }) {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<QuoteRequestForm>(emptyQuoteForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const featured = quoteIsFeaturedFor(profile?.plan);
  const set = <K extends keyof QuoteRequestForm>(key: K, value: QuoteRequestForm[K]) => setForm(f => ({ ...f, [key]: value }));
  const fieldError = (key: string) => errors[key] && <p role="alert" className="text-sm text-destructive">{errors[key]}</p>;
  const today = new Date(new Date().setHours(0, 0, 0, 0));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = quoteRequestSchema.safeParse(form);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) { const key = String(issue.path[0] ?? "form"); if (!next[key]) next[key] = issue.message; }
      setErrors(next); return;
    }
    setErrors({}); setBusy(true);
    const v = parsed.data;
    const { data, error } = await supabase.rpc("create_quote_request", {
      _title: v.title, _category: v.category, _brief: v.brief, _goals: v.goals, _deliverables: v.deliverables,
      _requirements: v.requirements || undefined, _budget_band: v.budget_band || undefined, _start_date: v.start_date || undefined,
      _target_date: v.target_date || undefined, _reference_url: v.reference_url || undefined, _tags: v.tags,
    });
    setBusy(false);
    if (error || !data) { setErrors({ form: error?.message ?? "Your quotation request could not be sent. Please try again." }); return; }
    await queryClient.invalidateQueries({ queryKey: quoteCenterKey(user?.id) });
    setOpen(false); setForm(emptyQuoteForm);
    toast({ title: "Quotation request sent", description: data.featured ? "It is tagged Featured and highlighted on Home. Workers' responses arrive in your notifications." : "Workers can now respond. Their responses arrive in your notifications." });
    navigate(`/quotes?request=${data.id}`);
  };

  return (<>
    <Button type="button" variant={variant} disabled={disabled} onClick={() => { setErrors({}); setOpen(true); }}><FileText aria-hidden="true" /> Request Quotation</Button>
    <Dialog open={open} onOpenChange={next => { if (!busy) setOpen(next); }}>
      <DialogContent className="workspace-theme max-h-[90vh] overflow-y-auto border-border bg-card text-card-foreground sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Request a quotation</DialogTitle>
          <DialogDescription>Describe the project in detail and workers will reply with their quotes. This is not a task post: there is no price and nothing to pay.</DialogDescription>
        </DialogHeader>
        <p className="flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/10 p-3 text-sm"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{featured ? "You're on Pro: this request will be tagged Featured and highlighted on Home." : "Pro clients' requests are tagged Featured and highlighted on Home."}</p>
        <form className="space-y-5" onSubmit={e => void submit(e)} noValidate>
          <div className="space-y-2"><Label htmlFor="quote-title">Project title</Label><Input id="quote-title" maxLength={QUOTE_LIMITS.titleMax} value={form.title} onChange={e => set("title", e.target.value)} />{fieldError("title")}</div>
          <div className="space-y-2"><Label htmlFor="quote-category">Category</Label>
            <Select value={form.category} onValueChange={v => set("category", v as QuoteRequestForm["category"])}><SelectTrigger id="quote-category"><SelectValue placeholder="Choose a category" /></SelectTrigger><SelectContent>{TASK_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>{fieldError("category")}</div>
          <div className="space-y-2"><Label htmlFor="quote-brief">Project overview</Label><Textarea id="quote-brief" rows={6} maxLength={QUOTE_LIMITS.briefMax} placeholder="Background, the current situation, and what needs to be done." value={form.brief} onChange={e => set("brief", e.target.value)} /><p className="text-xs text-muted-foreground">{form.brief.trim().length} characters · at least {QUOTE_LIMITS.briefMin}</p>{fieldError("brief")}</div>
          <div className="space-y-2"><Label htmlFor="quote-goals">Goals and success criteria</Label><Textarea id="quote-goals" rows={3} maxLength={QUOTE_LIMITS.sectionMax} placeholder="What result do you need, and how will you judge it?" value={form.goals} onChange={e => set("goals", e.target.value)} />{fieldError("goals")}</div>
          <div className="space-y-2"><Label htmlFor="quote-deliverables">Deliverables</Label><Textarea id="quote-deliverables" rows={3} maxLength={QUOTE_LIMITS.sectionMax} placeholder="The files, documents or results you expect to receive." value={form.deliverables} onChange={e => set("deliverables", e.target.value)} />{fieldError("deliverables")}</div>
          <div className="space-y-2"><Label htmlFor="quote-requirements">Skills, tools and experience needed (optional)</Label><Textarea id="quote-requirements" rows={3} maxLength={QUOTE_LIMITS.sectionMax} value={form.requirements} onChange={e => set("requirements", e.target.value)} />{fieldError("requirements")}</div>
          <div className="space-y-2"><Label htmlFor="quote-budget">Budget range (optional)</Label><PriceBandSelect id="quote-budget" value={form.budget_band} onChange={v => set("budget_band", v)} anyLabel="Not sure yet" />{fieldError("budget_band")}</div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="quote-start">Preferred start (optional)</Label><DatePicker id="quote-start" value={form.start_date} onChange={v => set("start_date", v)} minDate={today} />{fieldError("start_date")}</div>
            <div className="space-y-2"><Label htmlFor="quote-target">Target completion (optional)</Label><DatePicker id="quote-target" value={form.target_date} onChange={v => set("target_date", v)} minDate={today} />{fieldError("target_date")}</div>
          </div>
          <div className="space-y-2"><Label htmlFor="quote-reference">Reference link (optional)</Label><Input id="quote-reference" type="url" inputMode="url" placeholder="https://" value={form.reference_url} onChange={e => set("reference_url", e.target.value)} />{fieldError("reference_url")}</div>
          <TaskTagsInput value={form.tags} onChange={tags => set("tags", tags)} />
          {fieldError("form")}
          <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" disabled={busy}>{busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}{busy ? "Sending…" : "Send quotation request"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </>);
}
