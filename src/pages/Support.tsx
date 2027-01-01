import { professionalWording } from "@/lib/member-wording";
import { QUICK_REFRESH_MS } from "@/lib/refresh";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, Paperclip, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { AppLayout } from "@/components/app/AppLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { SUPPORT_BUCKET, SUPPORT_CATEGORIES, attachmentError, attachmentPath, supportCategoryLabel, supportStatusLabel, supportTicketSchema } from "@/lib/support";

type Reply = { id: string; author_name: string; body: string; created_at: string };
type Ticket = { id: string; ticket_code: string; subject: string; category: string; description: string; attachment_path: string | null; status: string; created_at: string; support_ticket_replies: Reply[] };

export const openSupportAttachment = async (path: string) => {
  const { data, error } = await supabase.storage.from(SUPPORT_BUCKET).createSignedUrl(path, 300);
  if (error || !data?.signedUrl) { toast({ variant: "destructive", title: "The attachment could not be opened" }); return; }
  window.open(data.signedUrl, "_blank", "noopener,noreferrer");
};

const Support = () => {
  const { user } = useAuth();
  const qc = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const { data: tickets, isLoading, error: loadError } = useQuery({
    queryKey: ["support-tickets", user?.id],
    enabled: !!user,
    refetchInterval: QUICK_REFRESH_MS,
    queryFn: async () => {
      const { data, error } = await supabase.from("support_tickets")
        .select("id,ticket_code,subject,category,description,attachment_path,status,created_at,support_ticket_replies(id,author_name,body,created_at)")
        .eq("user_id", user!.id).order("created_at", { ascending: false });
      if (error) throw error;
      return data as unknown as Ticket[];
    },
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const parsed = supportTicketSchema.safeParse({ subject, category, description });
    if (!parsed.success) { setError(parsed.error.issues[0].message); return; }
    const fileProblem = file ? attachmentError(file) : null;
    if (fileProblem) { setError(fileProblem); return; }
    setBusy(true); setError("");
    let path: string | null = null;
    if (file) {
      path = attachmentPath(user.id, file.name);
      const { error: uploadError } = await supabase.storage.from(SUPPORT_BUCKET).upload(path, file, { contentType: file.type });
      if (uploadError) { setBusy(false); setError("Your file could not be uploaded. Please try again."); return; }
    }
    const { error: insertError } = await supabase.from("support_tickets").insert({ user_id: user.id, subject: parsed.data.subject!, category: parsed.data.category!, description: parsed.data.description!, attachment_path: path });
    setBusy(false);
    if (insertError) { setError("Your request could not be sent. Please try again."); return; }
    setSubject(""); setCategory(""); setDescription(""); setFile(null);
    if (fileInput.current) fileInput.current.value = "";
    toast({ title: "Request sent", description: "Our team will review it and reply here." });
    void qc.invalidateQueries({ queryKey: ["support-tickets"] });
  };

  return (
    <AppLayout eyebrow="Support" title="How can we help?" description="Tell us what went wrong. Our team reviews every request and replies on this page.">
      <form onSubmit={submit} className="max-w-2xl space-y-4" noValidate>
        <div className="space-y-2"><Label htmlFor="support-subject">Subject</Label><Input id="support-subject" value={subject} maxLength={140} onChange={e => setSubject(e.target.value)} placeholder="A short summary of the issue" /></div>
        <div className="space-y-2"><Label htmlFor="support-category">Category</Label>
          <Select value={category} onValueChange={setCategory}><SelectTrigger id="support-category" aria-label="Category"><SelectValue placeholder="Choose a category" /></SelectTrigger>
            <SelectContent>{SUPPORT_CATEGORIES.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-2"><Label htmlFor="support-description">Describe the issue</Label><Textarea id="support-description" rows={6} maxLength={5000} value={description} onChange={e => setDescription(e.target.value)} placeholder="What happened, and what did you expect?" /></div>
        <div className="space-y-2"><Label htmlFor="support-file">Screenshot or file (optional)</Label>
          <Input id="support-file" ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif,application/pdf" onChange={e => { const next = e.target.files?.[0] ?? null; setFile(next); setError(next ? attachmentError(next) ?? "" : ""); }} />
          <p className="text-xs text-muted-foreground">PNG, JPG, WEBP, GIF or PDF, up to 5 MB. Only you and our team can open it.</p></div>
        {error && <p role="alert" className="text-sm text-destructive">{professionalWording(error)}</p>}
        <Button type="submit" disabled={busy}>{busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Send aria-hidden="true" />}{busy ? "Sending…" : "Send request"}</Button>
      </form>

      <section className="mt-10 max-w-3xl" aria-labelledby="my-tickets-heading">
        <h2 id="my-tickets-heading" className="text-xl font-semibold">Your requests</h2>
        {isLoading ? <LoaderCircle className="mt-4 h-6 w-6 animate-spin text-primary" aria-label="Loading your requests" />
          : loadError ? <p role="alert" className="mt-4 text-sm text-destructive">Your requests could not be loaded.</p>
          : !tickets?.length ? <p className="mt-4 text-sm text-muted-foreground">You have not sent any requests yet.</p>
          : <ul className="mt-4 space-y-3">{tickets.map(t => (
            <li key={t.id} className="rounded-lg border border-border bg-card p-4">
              <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs text-muted-foreground">{t.ticket_code}</span><Badge variant={t.status === "resolved" ? "default" : "outline"}>{supportStatusLabel(t.status)}</Badge><Badge variant="outline">{supportCategoryLabel(t.category)}</Badge><span className="text-xs text-muted-foreground">{new Date(t.created_at).toLocaleString()}</span></div>
              <h3 className="mt-2 break-words font-semibold">{t.subject}</h3>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">{t.description}</p>
              {t.attachment_path && <Button className="mt-2" size="sm" variant="outline" onClick={() => void openSupportAttachment(t.attachment_path!)}><Paperclip aria-hidden="true" />View attachment</Button>}
              {t.support_ticket_replies.length > 0 && <div className="mt-3 space-y-2 border-t border-border pt-3">{[...t.support_ticket_replies].sort((a, b) => a.created_at.localeCompare(b.created_at)).map(r => (
                <div key={r.id} className="rounded-md bg-primary/5 p-3 text-sm"><p className="text-xs text-muted-foreground">Reply from {r.author_name} · {new Date(r.created_at).toLocaleString()}</p><p className="mt-1 whitespace-pre-wrap break-words">{r.body}</p></div>))}</div>}
            </li>))}</ul>}
      </section>
    </AppLayout>
  );
};
export default Support;
