import { useCallback, useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { LoaderCircle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

type Overview = {
  approved_count: number;
  disputed: { id: string; title: string; price: number; dispute_reason: string | null; client_name: string; client_email: string; worker_name: string | null; worker_email: string | null }[];
  unverified_workers: { user_id: string; name: string; email: string; rating_avg: number }[];
};

const Admin = () => {
  const { user, loading } = useAuth();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [data, setData] = useState<Overview | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: ov, error } = await supabase.rpc("admin_overview");
    if (!error) setData(ov as unknown as Overview);
  }, []);

  useEffect(() => {
    if (!user) return;
    void supabase.rpc("is_admin").then(({ data: ok }) => {
      setIsAdmin(Boolean(ok));
      if (ok) void load();
    });
  }, [user, load]);

  if (loading || (user && isAdmin === null)) {
    return <main className="workspace-theme flex min-h-screen items-center justify-center bg-background"><LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading" /></main>;
  }
  if (!user) return <Navigate to="/auth" replace />;
  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const markVerified = async (id: string) => {
    setBusy(id);
    const { error } = await supabase.rpc("admin_mark_verified", { _user_id: id });
    setBusy(null);
    if (error) { toast({ variant: "destructive", title: "Could not verify worker" }); return; }
    toast({ title: "Worker verified" });
    await load();
  };

  return (
    <main className="workspace-theme min-h-screen bg-background text-foreground">
      <section className="container px-6 py-10">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl">Admin</h1>
          <Button asChild variant="outline" size="sm"><Link to="/dashboard">Back to dashboard</Link></Button>
        </div>
        {!data ? <p className="mt-8 text-muted-foreground">Loading…</p> : (
          <>
            <div className="mt-8 rounded-lg border border-border bg-card p-6">
              <p className="text-xs uppercase text-muted-foreground">Approved tasks</p>
              <p className="mt-1 text-4xl font-semibold tabular-nums">{data.approved_count}</p>
            </div>

            <h2 className="mt-10 text-xl font-semibold">Disputed tasks ({data.disputed.length})</h2>
            <div className="mt-3 divide-y divide-border rounded-lg border border-border bg-card">
              {data.disputed.length === 0 && <p className="p-5 text-sm text-muted-foreground">No disputes.</p>}
              {data.disputed.map((t) => (
                <article key={t.id} className="p-5 text-sm">
                  <p className="font-semibold">{t.title} · {Number(t.price).toFixed(2)}</p>
                  <p className="mt-1 text-muted-foreground">Client: {t.client_name} ({t.client_email}) · Worker: {t.worker_name ?? "—"} {t.worker_email ? `(${t.worker_email})` : ""}</p>
                  {t.dispute_reason && <p className="mt-2 whitespace-pre-wrap">{t.dispute_reason}</p>}
                </article>
              ))}
            </div>

            <h2 className="mt-10 text-xl font-semibold">Unverified workers ({data.unverified_workers.length})</h2>
            <div className="mt-3 divide-y divide-border rounded-lg border border-border bg-card">
              {data.unverified_workers.length === 0 && <p className="p-5 text-sm text-muted-foreground">Everyone is verified.</p>}
              {data.unverified_workers.map((w) => (
                <div key={w.user_id} className="flex items-center justify-between gap-4 p-5 text-sm">
                  <div><p className="font-medium">{w.name}</p><p className="text-muted-foreground">{w.email} · ★ {Number(w.rating_avg).toFixed(1)}</p></div>
                  <Button size="sm" onClick={() => void markVerified(w.user_id)} disabled={busy === w.user_id}><ShieldCheck aria-hidden="true" /> Mark Verified</Button>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </main>
  );
};

export default Admin;
