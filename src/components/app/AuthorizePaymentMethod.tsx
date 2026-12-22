import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { useState } from "react";
import { CreditCard, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { startWhopCheckout } from "@/lib/checkout";

/** Opens a Whop setup checkout that saves the client's card without charging it. */
export function AuthorizePaymentMethodButton({
  onBeforeRedirect,
  size,
}: {
  onBeforeRedirect?: () => void;
  size?: "sm" | "default";
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      size={size}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          onBeforeRedirect?.();
          window.location.href = await startWhopCheckout({ kind: "payment_method" });
        } catch (e) {
          setBusy(false);
          toast({
            title: "Could not open payment setup",
            description: (e as Error).message,
            variant: "destructive",
          });
        }
      }}
    >
      {busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <CreditCard aria-hidden="true" />}
      Authorise Payment Method
    </Button>
  );
}

export function ClientMethods() {
  const { profile, refreshProfile, user } = useAuth();
  const [busy, setBusy] = useState(false),
    [problem, setProblem] = useState("");
  const query = useQuery({
    queryKey: ["payment-method", user?.id],
    enabled: !!profile?.payment_method_on_file,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("manage-subscription", {
        body: { action: "method" },
      });
      if (error || typeof data?.linked !== "boolean") throw new Error("Payment setup unavailable");
      return Boolean(data.linked);
    },
  });
  const remove = async () => {
    if (
      busy ||
      !window.confirm(
        "Remove the current saved payment method from Whop? You may have to authorise another before posting.",
      )
    )
      return;
    setBusy(true);
    setProblem("");
    try {
      const { data, error } = await supabase.functions.invoke("manage-subscription", {
        body: { action: "remove_method" },
      });
      if (error || data?.removed !== true)
        throw new Error(
          "Removal was not confirmed. Check hourly work and active subscriptions, or contact support.",
        );
      await refreshProfile();
      await query.refetch();
      toast({ title: "Payment method removed" });
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="my-6 space-y-3">
      <h3 className="font-semibold">Saved payment method</h3>
      <p className="text-sm">
        {!profile?.payment_method_on_file
          ? "No authorised payment method."
          : query.isLoading
            ? "Checking Whop setup…"
            : query.isError
              ? "Could not load the saved method. Refresh or contact support."
              : query.data
                ? "A payment method is linked. Authorise a new one to replace it."
                : "Older authorisation. Authorise again to manage a method for this environment."}
      </p>
      <AuthorizePaymentMethodButton />{" "}
      {query.data && profile?.payment_method_on_file && (
        <Button variant="outline" disabled={busy} onClick={remove}>
          Remove saved method
        </Button>
      )}
      {problem && <p role="alert">{problem}</p>}
    </section>
  );
}
