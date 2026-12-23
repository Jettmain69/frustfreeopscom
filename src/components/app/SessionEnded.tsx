import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
/** Untrackable or remotely revoked tokens cannot load private data; ask for a fresh ordinary sign-in, never silently bypass the server check. */
export function SessionEnded() {
 const [busy,setBusy]=useState(false);
 return <main className="workspace-theme flex min-h-screen items-center justify-center bg-background px-6 text-foreground"><div className="w-full max-w-md rounded-lg border border-border bg-card p-8 text-center"><h1 className="text-2xl">Please sign in again</h1><p className="mt-3 text-sm text-muted-foreground">This login has ended or cannot be tracked as a device. A fresh sign-in keeps your account protected and lets you manage your devices.</p><Button className="mt-5" disabled={busy} onClick={async()=>{setBusy(true);await supabase.auth.signOut({scope:'local'});window.location.assign('/auth');}}>Go to sign in</Button></div></main>;
}
