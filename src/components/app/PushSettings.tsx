import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/auth-context";
import { disablePush, enablePush, pushEnabledHere, pushSupport, sendTestPush } from "@/lib/push";

const BLOCKED: Record<string, string> = {
  unsupported: "This browser does not support notifications. Try the latest Chrome, Edge, Firefox or Safari.",
  embedded: "Notifications cannot be turned on inside this preview. Open the app in its own browser tab and turn them on there.",
  "needs-install": "On iPhone and iPad, first add FrustFreeOps to your Home Screen: in Safari tap Share, then \"Add to Home Screen\". Open it from the new icon and turn notifications on here.",
};

/** Per-device switch for phone and closed-browser notifications. */
export function PushSettings() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const support = pushSupport();
  const key = ["push-enabled", user?.id];
  const { data: enabled = false, isLoading } = useQuery({ queryKey: key, enabled: Boolean(user) && support === "ok", queryFn: pushEnabledHere });
  const [busy, setBusy] = useState(false);

  const change = async (on: boolean) => {
    setBusy(true);
    try {
      if (on) await enablePush(); else await disablePush();
      toast({ title: on ? "Notifications are on for this device" : "Notifications are off for this device" });
    } catch (e) {
      toast({ title: "Notifications were not changed", description: e instanceof Error ? e.message : "Please try again.", variant: "destructive" });
    }
    await queryClient.invalidateQueries({ queryKey: key });
    setBusy(false);
  };
  const test = async () => {
    setBusy(true);
    try {
      const sent = await sendTestPush();
      toast(sent > 0 ? { title: "Test notification sent", description: "It should appear on this device in a few seconds." } : { title: "No device received the test", description: "Turn notifications off and on again, then retry.", variant: "destructive" });
    } catch (e) {
      toast({ title: "Test failed", description: e instanceof Error ? e.message : "Please try again.", variant: "destructive" });
    }
    setBusy(false);
  };

  return (
    <section id="notifications" className="mt-8 border-y border-border py-6" aria-labelledby="notifications-heading">
      <h2 id="notifications-heading" className="flex items-center gap-2 text-xl font-semibold"><BellRing className="h-5 w-5 text-primary" />Push notifications</h2>
      <p className="mt-1 text-sm text-muted-foreground">Get task, message, quotation and reminder alerts on this device even when FrustFreeOps is closed. Turn it on separately on each phone or computer you use.</p>
      {support !== "ok" ? <p className="mt-4 rounded-lg border border-border bg-muted/40 p-3 text-sm">{BLOCKED[support]}</p> : (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Switch id="push-switch" checked={enabled} disabled={busy || isLoading} onCheckedChange={on => void change(on)} />
            <Label htmlFor="push-switch">Notify me on this device</Label>
            {busy && <LoaderCircle className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Working" />}
          </div>
          {enabled && <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void test()}>Send a test notification</Button>}
        </div>
      )}
    </section>
  );
}
