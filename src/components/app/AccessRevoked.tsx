import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

/** The only screen a member sees after staff revoke their access. */
export function AccessRevoked({ banned }: { banned?: boolean }) {
  return <main className="workspace-theme flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
    <div role="alert" className="w-full max-w-md rounded-lg border border-border bg-card p-8 text-center">
      <ShieldAlert className="mx-auto h-10 w-10 text-destructive" aria-hidden="true" />
      <h1 className="mt-4 text-2xl font-semibold">{banned ? 'Your account has been banned' : 'Your access has been revoked'}</h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">{banned ? "Our team has banned this account for breaking the platform rules, so you can't use FrustFreeOps." : "Our team has paused this account, so you can't use FrustFreeOps right now."} If you think this is a mistake, contact our support team and we'll review it.</p>
      <Button className="mt-6" variant="outline" onClick={() => void supabase.auth.signOut({ scope: "local" })}>Sign out</Button>
    </div>
  </main>;
}
