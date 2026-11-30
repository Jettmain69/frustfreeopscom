import { useState } from "react";
import { CreditCard, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { startWhopCheckout } from "@/lib/checkout";

/** Opens a Whop setup checkout that saves the client's card without charging it. */
export function AuthorizePaymentMethodButton({ onBeforeRedirect, size }: { onBeforeRedirect?: () => void; size?: "sm" | "default" }) {
  const [busy, setBusy] = useState(false);
  return <Button type="button" size={size} disabled={busy} onClick={async () => {
    setBusy(true);
    try { onBeforeRedirect?.(); window.location.href = await startWhopCheckout({ kind: "payment_method" }); }
    catch (e) { setBusy(false); toast({ title: "Could not open payment setup", description: (e as Error).message, variant: "destructive" }); }
  }}>{busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <CreditCard aria-hidden="true" />}Authorize Payment Method</Button>;
}
