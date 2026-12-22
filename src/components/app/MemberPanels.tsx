import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/auth-context";
import { useRoleSwitch } from "./use-role-switch";
import { COUNTRIES, statesForCountry } from "@/lib/signup";
import { describeLoginDevice } from "@/lib/login-sessions";
import { account, type Member } from "@/lib/member-settings";
import { VerifyContact } from "./Credentials";
import { supabase } from "@/integrations/supabase/client";

export function MemberPanels({ panel }: { panel: string }) {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ["member-settings", user?.id],
    queryFn: () => account("read"),
    enabled: !!user,
    staleTime: 60000,
    gcTime: 0,
  });
  if (query.isError)
    return (
      <p role="alert">
        {query.error.message} <Button onClick={() => query.refetch()}>Retry</Button>
      </p>
    );
  return query.data ? (
    <Editor key={panel} saved={query.data} panel={panel} />
  ) : (
    <p role="status">Loading settings…</p>
  );
}
function Editor({ saved, panel }: { saved: Member; panel: string }) {
  const { profile, user, role, refreshProfile } = useAuth();
  const cache = useQueryClient(),
    switcher = useRoleSwitch();
  const [draft, set] = useState(saved);
  const [busy, working] = useState(false),
    [notice, report] = useState("");
  const [resetId, reset] = useState(0);
  const restore = () => {
    set(saved);
    choose(profile?.country ?? "");
    reset((n) => n + 1);
    report("");
  };
  const run = async (action: string, payload: Parameters<typeof account>[1] = {}) => {
    if (busy) return;
    working(true);
    report("");
    try {
      const result = await account(action, payload);
      if (action === "deactivate") {
        window.location.reload();
        return;
      }
      if (action === "export") {
        const url = URL.createObjectURL(
          new Blob([JSON.stringify(result, null, 2)], { type: "application/json" }),
        );
        const a = document.createElement("a");
        a.href = url;
        a.download = "my-frustfreeops-data.json";
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 10000);
        report("Export generated. Keep the downloaded file private.");
        return;
      }
      cache.setQueryData(["member-settings", user?.id], result);
      set(result);
      if (action === "personal") await refreshProfile();
      if (action === "alerts") await cache.invalidateQueries({ queryKey: ["notifications"] });
      report("Changes saved.");
    } catch (e) {
      report((e as Error).message);
    } finally {
      working(false);
    }
  };
  const form = (action: string, children: ReactNode) => (
    <form
      key={action + resetId}
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const values = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        void run(
          action,
          action === "addresses"
            ? draft.addresses
            : action === "billing"
              ? draft.billing
              : action === "personal"
                ? values
                : action === "privacy"
                  ? { restricted: draft.restricted, share_presence: draft.share_presence }
                  : {
                      email_alerts: draft.email_alerts,
                      projects: draft.projects,
                      messages: draft.messages,
                      payments: draft.payments,
                    },
        );
      }}
    >
      {children}
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy}>Save Changes</Button>
        <Button variant="outline" type="button" onClick={restore}>
          Reset
        </Button>
        <Button variant="ghost" type="button" onClick={restore}>
          Cancel
        </Button>
      </div>
    </form>
  );
  const toggle = (
    key: "restricted" | "share_presence" | "email_alerts" | "projects" | "payments" | "messages",
    label: string,
  ) => (
    <label className="flex gap-3 items-center">
      <input
        className="h-4 w-4 accent-primary"
        type="checkbox"
        checked={draft[key]}
        onChange={(e) => set({ ...draft, [key]: e.target.checked })}
      />
      {label}
    </label>
  );
  const [country, choose] = useState(profile?.country ?? "");
  const states = statesForCountry(country);
  const names = profile?.name?.trim().split(/\s+/) ?? [];
  return (
    <fieldset disabled={busy} className="my-6 min-w-0 space-y-6 text-sm">
      {panel === "personal" && (
        <>
          {form(
            "personal",
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                {["first", "last"].map((key, i) => (
                  <label key={key}>
                    {i ? "Last" : "First"} name
                    <Input
                      name={key}
                      required
                      maxLength={60}
                      defaultValue={
                        i ? (saved.last_name ?? names.slice(1).join(" ")) : (saved.first_name ?? names[0])
                      }
                    />
                  </label>
                ))}
              </div>
              <p>Profile location may appear on your projects. Private addresses stay separate.</p>
              <label className="block">
                Country
                <select
                  className="block w-full rounded border bg-background p-2"
                  required
                  name="country"
                  defaultValue={profile?.country ?? ""}
                  onChange={(e) => choose(e.target.value)}
                >
                  <option value="">Choose country</option>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                State or region
                <select key={country} name="state" required className="block w-full rounded border bg-background p-2"
                  defaultValue={country===profile?.country?profile.state??"":""}>
                  <option value="">Choose state or region</option>
                  {states.map(s=><option key={s}>{s}</option>)}
                </select>
              </label>
              <label className="block">
                City
                <Input name="city" maxLength={100} defaultValue={profile?.city ?? ""} />
              </label>
            </>,
          )}
          <VerifyContact kind="email" />
          <VerifyContact kind="phone" />
          {form(
            "addresses",
            <>
              <h3 className="font-semibold">Private addresses</h3>
              {!draft.addresses.length && <p>No saved addresses.</p>}
              {draft.addresses.map((a, i) => (
                <div key={i} className="space-y-2 rounded-lg border p-3">
                  <label>
                    Address type
                    <select
                      className="ml-3 rounded bg-background p-2"
                      value={a.type}
                      onChange={(e) =>
                        set({
                          ...draft,
                          addresses: draft.addresses.map((v, j) =>
                            i === j ? { ...v, type: e.target.value } : v,
                          ),
                        })
                      }
                    >
                      <option>Residential</option>
                      <option>Business</option>
                    </select>
                  </label>
                  <label className="block">
                    Full address
                    <Input
                      required
                      minLength={5}
                      maxLength={400}
                      value={a.address}
                      onChange={(e) =>
                        set({
                          ...draft,
                          addresses: draft.addresses.map((v, j) =>
                            i === j ? { ...v, address: e.target.value } : v,
                          ),
                        })
                      }
                    />
                  </label>
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() => set({ ...draft, addresses: draft.addresses.filter((_, j) => j !== i) })}
                  >
                    Delete address
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                disabled={draft.addresses.length >= 12}
                onClick={() =>
                  set({ ...draft, addresses: [...draft.addresses, { type: "Residential", address: "" }] })
                }
              >
                Add address
              </Button>
            </>,
          )}
        </>
      )}
      {panel === "privacy" && (
        <>
          {form(
            "privacy",
            <>
              <p>
                Public profiles can be discovered by eligible members. Restricted profiles are hidden from
                discovery. Project partners and authorised staff retain necessary access.
              </p>
              {toggle("restricted", "Restrict my profile")}
              {toggle("share_presence", "Share my recent online activity")}
            </>,
          )}
          <h3 className="font-semibold">Blocked accounts</h3>
          <p>Blocking hides profiles from each other in discovery. Existing projects remain accessible.</p>
          {!saved.blocked.length && <p>No blocked accounts.</p>}
          {saved.blocked.map((b) => (
            <p key={b.id}>
              {b.name}{" "}
              <Button
                variant="outline"
                onClick={() => {
                  if (confirm("Unblock this account?")) void run("unblock", { target: b.id });
                }}
              >
                Unblock
              </Button>
            </p>
          ))}
        </>
      )}
      {panel === "notifications" &&
        form(
          "alerts",
          <>
            <h3 className="font-semibold">Delivery channels</h3>
            {toggle("email_alerts", "Email copies of alerts and support replies")}
            <p>
              Configure device push below. Sign-in codes, security and provider receipts are independent of
              these choices.
            </p>
            <h3 className="font-semibold">Alert categories</h3>
            <p>
              Applies to new alerts across the app, push and email. Messages and transactions stay in your
              history.
            </p>
            {toggle("projects", "Project creation, progress and completion")}
            {toggle("payments", role === "client" ? "Payments and refunds" : "Payments and withdrawals")}
            {toggle("messages", "Messages and replies")}
          </>,
        )}
      {panel === "billing" &&
        role === "client" &&
        form(
          "billing",
          <>
            <p>
              Private billing details for your account. Manage invoice details and payment methods directly with
              Whop. Never enter card or bank details here.
            </p>
            <label className="block">
              Billing address
              <Input
                maxLength={400}
                value={draft.billing.address ?? ""}
                onChange={(e) => set({ ...draft, billing: { ...draft.billing, address: e.target.value } })}
              />
            </label>
            <label className="block">
              Business VAT or tax registration (optional)
              <Input
                maxLength={60}
                value={draft.billing.tax ?? ""}
                onChange={(e) => set({ ...draft, billing: { ...draft.billing, tax: e.target.value } })}
              />
            </label>
          </>,
        )}
      {panel === "security" && (
        <>
          <h3 className="font-semibold">Recent logins</h3>
          {!saved.logins.length && <p>No recorded logins.</p>}
          {saved.logins.map((l, i) => (
            <p key={i}>
              {new Date(l.signed_in_at).toLocaleString()} ·{" "}
              {l.device ? describeLoginDevice(l.device).name : "Unavailable"} · Location — Unavailable
            </p>
          ))}
        </>
      )}
      {panel === "account" && (
        <>
          <p>Switch roles under this account. Client Pro tools stay with the Client role.</p>
          <Button disabled={switcher.busy} onClick={switcher.run}>
            {switcher.label}
          </Button>
          <h3 className="font-semibold">Your data</h3>
          <Button variant="outline" onClick={() => run("export")}>
            Request and download my data
          </Button>
          <h3 className="font-semibold">Temporary deactivation</h3>
          <p>
            Hide your listing and pause workspace access. Other sessions end. Sign in to reactivate.
            Subscriptions continue until cancelled.
          </p>
          <Button
            variant="outline"
            onClick={() => {
              if (confirm("Deactivate your account and end other sessions?")) void run("deactivate");
            }}
          >
            Deactivate account
          </Button>
          {saved.deletion_requested_at ? (
            <p>Deletion requested on {new Date(saved.deletion_requested_at).toLocaleDateString()}.</p>
          ) : (
            <VerifyContact kind="delete" />
          )}
        </>
      )}
      <p role="status" className="break-words">
        {busy ? "Saving…" : notice}
      </p>
    </fieldset>
  );
}

export function Reactivate() {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <main className="container max-w-lg space-y-5 py-20">
      <h1>Account deactivated</h1>
      <Button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await account("reactivate");
            window.location.reload();
          } catch (e) {
            setError((e as Error).message);
            setBusy(false);
          }
        }}
      >
        Reactivate account
      </Button>
      <Button variant="outline" onClick={() => supabase.auth.signOut({ scope: "local" })}>
        Sign out
      </Button>
      <p role="alert">{error}</p>
    </main>
  );
}
export function BlockAccount({ id }: { id: string }) {
  const { user } = useAuth();
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  if (!user || id === user.id) return null;
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={async () => {
          if (
            !confirm("Hide your profiles from one another in discovery? Existing projects remain accessible.")
          )
            return;
          setBusy(true);
          try {
            await account("block", { target: id });
            setMessage("Blocked.");
          } catch (e) {
            setMessage((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        Block account
      </Button>
      {message && (
        <Link to="/settings#privacy" role="status">
          {message} Privacy settings
        </Link>
      )}
    </>
  );
}
