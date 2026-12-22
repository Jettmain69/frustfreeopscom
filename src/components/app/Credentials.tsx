import { useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { useAuth } from "@/contexts/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { account } from "@/lib/member-settings";

export function VerifyContact({ kind }: { kind: "email" | "phone" | "delete" }) {
  const { user, refreshProfile } = useAuth();
  const deleting = kind === "delete",
    phone = kind === "phone";
  const [value, setValue] = useState(""),
    [code, setCode] = useState(""),
    [sent, setSent] = useState(false);
  const [current, setCurrent] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [retry, setRetry] = useState(0);
  const target = deleting ? (user?.email ?? "") : value.trim();
  const send = async () => {
    if (busy) return;
    if (Date.now() < retry) {
      setMessage("Wait a minute before requesting another code.");
      return;
    }
    if (phone ? !/^\+[1-9]\d{7,14}$/.test(target) : !/^\S+@\S+\.\S+$/.test(target)) {
      setMessage(phone ? "Include the international dialling code." : "Enter a valid email.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const { error } = deleting
        ? await supabase.auth.signInWithOtp({ email: target, options: { shouldCreateUser: false } })
        : await supabase.auth.updateUser(phone ? { phone: target } : { email: target });
      if (error) throw error;
      setSent(true);
      setRetry(Date.now() + 60000);
      setCode("");
      setMessage(
        phone
          ? "Enter the SMS code."
          : deleting
            ? "Enter the sign-in code from your registered email."
            : "Check both inboxes. Enter the code for the selected address. If no code arrives, check the address is available.",
      );
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const verify = async () => {
    if (busy || !code.trim()) return;
    if (
      deleting &&
      !window.confirm(
        "Request permanent deletion? This cannot be undone after processing. Financial and dispute records may be retained.",
      )
    )
      return;
    setBusy(true);
    setMessage("");
    try {
      const token = code.trim();
      const { error } = await supabase.auth.verifyOtp(
        phone
          ? { type: "phone_change", phone: target, token }
          : { type: deleting ? "email" : "email_change", email: current ? user!.email! : target, token },
      );
      if (error) throw error;
      setCode("");
      if (deleting) {
        await account("delete");
        window.location.reload();
        return;
      }
      const result = await supabase.auth.getUser();
      if (result.error) throw result.error;
      const saved = phone ? result.data.user.phone : result.data.user.email;
      if (saved?.replace(/^\+/, "").toLowerCase() !== target.replace(/^\+/, "").toLowerCase()) {
        setCurrent(!current);
        setMessage("The change is pending. Enter the code from the other inbox.");
        return;
      }
      await refreshProfile();
      setSent(false);
      setValue("");
      setMessage("Verified and updated.");
    } catch (e) {
      setMessage((e as Error).message + " Check the code or request another if it expired.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="space-y-3 rounded-lg border p-4">
      <h3 className="font-semibold">
        {deleting ? "Request permanent deletion" : phone ? "Mobile number" : "Registered email"}
      </h3>
      {deleting ? (
        <p>
          Verify your identity by email. Resolve open projects, disputes, balances and pending payments first.
          Requests are reviewed before removal.
        </p>
      ) : (
        <>
          <p className="break-all text-muted-foreground">
            {phone ? user?.phone || "No verified mobile number" : user?.email}
          </p>
          <label className="block">
            {phone ? "New mobile number including country code" : "New email"}
            <Input
              type={phone ? "tel" : "email"}
              value={value}
              disabled={sent || busy}
              onChange={(e) => setValue(e.target.value)}
            />
          </label>
        </>
      )}
      {sent && (
        <>
          {kind === "email" && (
            <label className="block">
              <input type="checkbox" checked={current} onChange={(e) => setCurrent(e.target.checked)} /> Use the
              code sent to my current address
            </label>
          )}
          <label className="block">
            Verification code
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <Button
            variant={deleting ? "destructive" : "default"}
            disabled={busy || !code.trim()}
            onClick={verify}
          >
            {deleting ? "Verify and request deletion" : "Verify change"}
          </Button>{" "}
        </>
      )}
      <Button variant="outline" disabled={busy} onClick={send}>
        {busy ? "Please wait…" : sent ? "Resend code" : "Send verification code"}
      </Button>
      <Button
        variant="ghost"
        disabled={busy}
        onClick={() => {
          setValue("");
          setCode("");
          setSent(false);
          setCurrent(false);
          setMessage("");
        }}
      >
        Cancel
      </Button>
      {message && <p role="status">{message}</p>}
    </section>
  );
}

export function PasswordChange() {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  if (!user?.identities?.some((i) => i.provider === "email"))
    return <p>Manage your password with your social sign-in provider.</p>;
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const form = e.currentTarget,
          fields = new FormData(form);
        const current = String(fields.get("current")),
          password = String(fields.get("next"));
        if (password !== fields.get("confirm") || password === current) {
          setMessage("Choose a different password and repeat it exactly.");
          return;
        }
        setBusy(true);
        setMessage("");
        try {
          // A transient Auth client cannot replace the current browser session.
          const verifier = createClient(
            import.meta.env.VITE_SUPABASE_URL,
            import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            {
              auth: {
                persistSession: false,
                autoRefreshToken: false,
                detectSessionInUrl: false,
                storageKey: "password-check",
              },
            },
          );
          const { data, error } = await verifier.auth.signInWithPassword({
            email: user.email!,
            password: current,
          });
          if (error || data.user?.id !== user.id)
            throw new Error(error?.message ?? "Current password could not be verified.");
          await verifier.auth.signOut({ scope: "local" });
          const result = await supabase.auth.updateUser({ password, current_password: current });
          if (result.error) throw result.error;
          form.reset();
          setMessage("Password changed.");
        } catch (e) {
          setMessage((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3 className="font-semibold">Change password</h3>
      {["current", "next", "confirm"].map((key, i) => (
        <label className="block" key={key}>
          {["Current password", "New password", "Repeat new password"][i]}
          <Input
            name={key}
            type="password"
            autoComplete={i ? "new-password" : "current-password"}
            required
            minLength={i ? 8 : 1}
          />
        </label>
      ))}
      <Button disabled={busy}>Save Changes</Button>{" "}
      <Button type="reset" disabled={busy} variant="outline" onClick={() => setMessage("")}>
        Cancel
      </Button>
      <p role="status">{message}</p>
    </form>
  );
}
