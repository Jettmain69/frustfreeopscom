import { professionalWording } from "@/lib/member-wording";
import { useState } from "react";
import type { FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, DoorOpen, Lock } from "lucide-react";
import { AppLayout } from "@/components/app/AppLayout";
import { AlertDialog, AlertDialogAction, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/auth-context";
import { usePlatformFlag } from "@/hooks/use-feature-flags";
import { supabase } from "@/integrations/supabase/client";
import { DIAL_CODES, DTO_POINTS, DTO_TITLE, DTO_WAITLIST_CONFIRMATION, dtoFormError, type DtoForm } from "@/lib/dto";

/** Door to Opportunities: workers only. The waitlist stays locked until platform_config.dto_waitlist_open is switched on. */
const Dto = () => {
  const { user, role, viewOnly } = useAuth();
  const queryClient = useQueryClient();
  const open = usePlatformFlag("dto_waitlist_open");
  const [formOpen, setFormOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState<DtoForm>({ email: user?.email ?? "", countryCode: "+91", phone: "", intro: "", canWorkOn: "", experience: "" });
  const joined = useQuery({
    queryKey: ["dto-waitlist-entry", user?.id],
    enabled: Boolean(user),
    queryFn: async () => { const { data, error } = await supabase.from("dto_waitlist").select("id").eq("user_id", user!.id).maybeSingle(); if (error) throw error; return Boolean(data); },
  });
  if (role && role !== "worker") return <Navigate to="/home" replace />;
  const set = (field: keyof DtoForm) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [field]: e.target.value }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = dtoFormError(form);
    if (problem) { setError(problem); return; }
    setBusy(true); setError("");
    const { error: failed } = await supabase.rpc("join_dto_waitlist", { _email: form.email, _country_code: form.countryCode, _phone: form.phone, _intro: form.intro, _can_work_on: form.canWorkOn, _experience: form.experience });
    setBusy(false);
    if (failed) { setError(failed.message); return; }
    setFormOpen(false); setDone(true);
    void queryClient.invalidateQueries({ queryKey: ["dto-waitlist-entry"] });
  };
  return (
    <AppLayout eyebrow="DTO" title={`Welcome to ${DTO_TITLE}`} description="For talented people who are still waiting for their first real break.">
      <div className="max-w-2xl space-y-6">
        <section className="rounded-lg border border-border bg-card p-6">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><DoorOpen className="h-5 w-5 text-primary" aria-hidden="true" />Is this you?</h2>
          <ul className="mt-4 space-y-3">{DTO_POINTS.map(point => <li key={point} className="flex gap-3 text-sm"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /><span>{point}</span></li>)}</ul>
        </section>
        <section className="space-y-3 text-sm leading-6">
          <p className="text-base font-semibold">Then this door is open for you.</p>
          <p>Work on one of our projects and get your work featured on our platform, so it reaches the people who need to see it. You are credited on the project, with your platform username shown beside your work.</p>
          <p className="text-muted-foreground">Taking part requires a signed agreement.</p>
          <p>Want to know more? Join our waitlist to book a call with our team, and we'll talk through how we can help you.</p>
        </section>
        <div className="flex flex-wrap items-center gap-3">
          {viewOnly ? <Button disabled aria-disabled="true"><Lock aria-hidden="true" />Join our waitlist</Button>
            : joined.data ? <p role="status" className="text-sm font-medium text-primary">You're on the waitlist. We'll email you when it's your turn.</p>
            : open ? <Button onClick={() => { setError(""); setFormOpen(true); }}>Join our waitlist</Button>
            : <><Button disabled aria-disabled="true"><Lock aria-hidden="true" />Join our waitlist</Button><span className="soon-glow rounded-full border border-primary/50 bg-primary/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-primary">Coming soon</span></>}
        </div>
      </div>

      <Dialog open={formOpen} onOpenChange={o => { if (!busy) setFormOpen(o); }}>
        <DialogContent className="workspace-theme max-h-[90vh] overflow-y-auto border-border bg-card text-card-foreground sm:max-w-xl">
          <DialogHeader><DialogTitle>Join the {DTO_TITLE} waitlist</DialogTitle><DialogDescription>Tell us about yourself so our team can prepare for your call.</DialogDescription></DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1"><Label htmlFor="dto-email">Email</Label><Input id="dto-email" type="email" maxLength={255} required value={form.email} onChange={set("email")} /></div>
            <div className="space-y-1"><Label htmlFor="dto-phone">Phone number</Label><div className="flex gap-2">
              <Select value={form.countryCode} onValueChange={v => setForm(f => ({ ...f, countryCode: v }))}><SelectTrigger className="w-28" aria-label="Country code"><SelectValue /></SelectTrigger><SelectContent>{DIAL_CODES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>
              <Input id="dto-phone" type="tel" inputMode="tel" maxLength={20} required value={form.phone} onChange={set("phone")} />
            </div></div>
            <div className="space-y-1"><Label htmlFor="dto-intro">Introduce yourself</Label><Textarea id="dto-intro" rows={3} maxLength={2000} required value={form.intro} onChange={set("intro")} /></div>
            <div className="space-y-1"><Label htmlFor="dto-work">What can you work on?</Label><Textarea id="dto-work" rows={3} maxLength={2000} required value={form.canWorkOn} onChange={set("canWorkOn")} /></div>
            <div className="space-y-1"><Label htmlFor="dto-experience">Your experience in the field so far</Label><Textarea id="dto-experience" rows={3} maxLength={2000} required value={form.experience} onChange={set("experience")} /></div>
            {error && <p role="alert" className="text-sm text-destructive">{professionalWording(error)}</p>}
            <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={() => setFormOpen(false)}>Close</Button><Button type="submit" disabled={busy}>{busy ? "Joining…" : "Join waitlist"}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <AlertDialog open={done} onOpenChange={setDone}>
        <AlertDialogContent className="workspace-theme border-border bg-card text-card-foreground">
          <AlertDialogHeader><AlertDialogTitle>You're on the waitlist</AlertDialogTitle><AlertDialogDescription>{DTO_WAITLIST_CONFIRMATION}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogAction>Got it</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
};
export default Dto;
