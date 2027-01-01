import { professionalWording } from "@/lib/member-wording";
import { useState } from "react";
import { Navigate } from "react-router-dom";
import { teamCan } from "@/lib/team-access";
import type { FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { LoaderCircle, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { AppLayout } from "@/components/app/AppLayout";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";

const Suggestions = () => {
  const { user } = useAuth();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const text = body.trim();
    if (text.length < 3) { setError("Please write at least 3 characters."); return; }
    setBusy(true); setError("");
    const { error } = await supabase.from("suggestions").insert({ user_id: user!.id, body: text });
    setBusy(false);
    if (error) { setError("Your suggestion could not be sent. Please try again."); return; }
    setBody(""); toast({ title: "Thanks! Your suggestion was sent." });
  };
  return (
    <AppLayout eyebrow="Suggestion Box" title="Share an idea" description="Tell us what would make FrustFreeOps better for you.">
      <form onSubmit={submit} className="max-w-2xl space-y-3">
        <Label htmlFor="suggestion">Your suggestion</Label>
        <Textarea id="suggestion" value={body} onChange={e => setBody(e.target.value)} maxLength={2000} rows={6} />
        {error && <p role="alert" className="text-sm text-destructive">{professionalWording(error)}</p>}
        <Button type="submit" disabled={busy}>{busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Send aria-hidden="true" />}Submit</Button>
      </form>
    </AppLayout>
  );
};
export default Suggestions;

type SuggestionRow = { id: string; body: string; created_at: string; name: string | null; email: string | null };
export const AdminSuggestions = () => {
  const { user, teamRole, loading } = useAuth();
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-suggestions"],
    enabled: !loading && !!user && teamCan(teamRole, 'support_read'),
    queryFn: async () => { const { data, error } = await supabase.rpc("admin_suggestions"); if (error) throw error; return data as unknown as SuggestionRow[]; },
  });
  if (loading) return <p role="status">Checking team access…</p>;
  if (!user) return <Navigate to="/team-login" replace />;
  if (!teamCan(teamRole, 'support_read')) return <Navigate to="/admin" replace />;
  return (
    <AppLayout adminOnly eyebrow="Admin" title="Suggestions" description="Everything clients and professionals have submitted, newest first.">
      {isLoading ? <LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading suggestions" />
        : error ? <p role="alert" className="text-sm text-destructive">Suggestions could not be loaded.</p>
        : !data?.length ? <p className="text-sm text-muted-foreground">No suggestions yet.</p>
        : <ul className="space-y-3">{data.map(s => (
          <li key={s.id} className="rounded-lg border border-border bg-card p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"><p className="font-semibold">{s.name ?? "Unknown member"}</p><p className="text-xs text-muted-foreground">{new Date(s.created_at).toLocaleString()}</p></div>
            {s.email && <p className="text-xs text-muted-foreground">{s.email}</p>}
            <p className="mt-3 whitespace-pre-wrap text-sm">{s.body}</p>
          </li>))}</ul>}
    </AppLayout>
  );
};
