import { useState } from "react";
import { LoaderCircle, LogOut, Monitor, RefreshCw, Smartphone } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { describeLoginDevice, parseLoginSessions, type LoginSession } from "@/lib/login-sessions";
import { disablePush } from "@/lib/push";

const dateFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const sessionDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unknown" : dateFormatter.format(date);
};

/** The account's real Auth sessions, with owner-only remote revocation. */
export function LoginSessionsSettings() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [target, setTarget] = useState<LoginSession | null>(null);
  const [confirm, setConfirm] = useState<"others" | "all" | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const sessionsQuery = useQuery({
    queryKey: ["login-sessions", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error: failed } = await supabase.rpc("my_login_sessions");
      if (failed) throw new Error(failed.message);
      return parseLoginSessions(data);
    },
  });
  const sessions = sessionsQuery.data ?? [];
  const otherCount = sessions.filter(session => !session.isCurrent).length;
  const currentIdentified = sessions.some(session => session.isCurrent);
  const refresh = async () => { await queryClient.invalidateQueries({ queryKey: ["login-sessions", user?.id] }); };

  const revokeOne = async () => {
    const session = target;
    if (!session) return;
    setBusy(session.id); setError("");
    const { data, error: failed } = await supabase.rpc("revoke_login_session", { _session_id: session.id });
    setBusy(null); setTarget(null);
    if (failed) { setError(failed.message); return; }
    await refresh();
    toast(data ? { title: "Device logged out", description: `${describeLoginDevice(session.userAgent).name} will need to sign in again.` } : { title: "Session already ended", description: "That device was already logged out." });
  };

  const signOutOthers = async () => {
    setBusy("others"); setError("");
    const { error: failed } = await supabase.auth.signOut({ scope: "others" });
    setBusy(null); setConfirm(null);
    if (failed) { setError(failed.message); return; }
    await refresh();
    toast({ title: "Other devices logged out", description: "Only this device's login session remains active." });
  };

  const signOutAll = async () => {
    setBusy("all"); setError("");
    await disablePush().catch(() => undefined);
    const { error: failed } = await supabase.auth.signOut({ scope: "global" });
    if (failed) { setBusy(null); setConfirm(null); setError(failed.message); return; }
    navigate("/auth", { replace: true });
  };

  return <section id="login-sessions" className="mt-8 scroll-mt-24 border-y border-border py-6" aria-labelledby="login-sessions-heading">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 id="login-sessions-heading" className="text-xl font-semibold">Login sessions</h2><p className="mt-1 text-sm text-muted-foreground">See where your account is signed in and log out of devices you don't recognise or no longer use.</p></div>
      <Button variant="ghost" size="icon" aria-label="Refresh login sessions" disabled={sessionsQuery.isFetching || busy !== null} onClick={() => void refresh()}><RefreshCw className={sessionsQuery.isFetching ? "animate-spin" : ""} /></Button>
    </div>
    {(error || sessionsQuery.error) && <p role="alert" className="mt-3 text-sm text-destructive">{error || (sessionsQuery.error instanceof Error ? sessionsQuery.error.message : "Login sessions could not be loaded.")}</p>}
    {sessionsQuery.isLoading ? <LoaderCircle className="mt-5 animate-spin text-primary" aria-label="Loading login sessions" /> : <div className="mt-4 space-y-3">
      {sessions.length === 0 ? <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">No active login sessions were found. Refresh after signing in again.</p> : sessions.map(session => {
        const device = describeLoginDevice(session.userAgent);
        const DeviceIcon = device.mobile ? Smartphone : Monitor;
        return <article key={session.id} className="rounded-lg border border-border bg-card p-4">
          <div className="flex items-start gap-3">
            <DeviceIcon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold">{device.name}</h3>{session.isCurrent && <Badge>This device</Badge>}</div><p className="mt-1 text-xs text-muted-foreground">Signed in {sessionDate(session.createdAt)} · Last active {sessionDate(session.lastActiveAt)}</p></div>
            {!session.isCurrent && currentIdentified && <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => { setError(""); setTarget(session); }}><LogOut />Log out</Button>}
          </div>
        </article>;
      })}
    </div>}
    {!sessionsQuery.isLoading && sessions.length > 0 && <>
      <div className="mt-5 flex flex-col gap-2 sm:flex-row"><Button variant="outline" disabled={busy !== null || otherCount === 0 || !currentIdentified} onClick={() => { setError(""); setConfirm("others"); }}>{busy === "others" ? <LoaderCircle className="animate-spin" /> : <LogOut />}Log out of other devices</Button><Button variant="destructive" disabled={busy !== null} onClick={() => { setError(""); setConfirm("all"); }}>{busy === "all" ? <LoaderCircle className="animate-spin" /> : <LogOut />}Log out of all devices</Button></div>
      {!currentIdentified && <p role="status" className="mt-3 text-sm text-muted-foreground">This login cannot identify the current device. Sign in again to manage individual or other devices; logging out of all devices is still available.</p>}
      <p className="mt-2 text-xs text-muted-foreground">Other devices lose workspace access on their next request. Previously loaded pages may remain visible.</p>
    </>}

    <AlertDialog open={target !== null} onOpenChange={open => { if (!open && busy === null) setTarget(null); }}>
      <AlertDialogContent className="workspace-theme"><AlertDialogHeader><AlertDialogTitle>Log out of this device?</AlertDialogTitle><AlertDialogDescription>{target ? `${describeLoginDevice(target.userAgent).name} will need to sign in again to access your account.` : ""}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy !== null}>Cancel</AlertDialogCancel><AlertDialogAction disabled={busy !== null} onClick={event => { event.preventDefault(); void revokeOne(); }}>{busy ? <LoaderCircle className="animate-spin" /> : null}Log out device</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
    </AlertDialog>
    <AlertDialog open={confirm === "others"} onOpenChange={open => { if (!open && busy === null) setConfirm(null); }}>
      <AlertDialogContent className="workspace-theme"><AlertDialogHeader><AlertDialogTitle>Log out of all other devices?</AlertDialogTitle><AlertDialogDescription>Every device except this one will need to sign in again.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy !== null}>Cancel</AlertDialogCancel><AlertDialogAction disabled={busy !== null} onClick={event => { event.preventDefault(); void signOutOthers(); }}>Log out other devices</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
    </AlertDialog>
    <AlertDialog open={confirm === "all"} onOpenChange={open => { if (!open && busy === null) setConfirm(null); }}>
      <AlertDialogContent className="workspace-theme"><AlertDialogHeader><AlertDialogTitle>Log out of all devices?</AlertDialogTitle><AlertDialogDescription>This includes the device you're using now. You'll need to sign in again everywhere.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy !== null}>Cancel</AlertDialogCancel><AlertDialogAction disabled={busy !== null} onClick={event => { event.preventDefault(); void signOutAll(); }}>Log out of all devices</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
    </AlertDialog>
  </section>;
}
