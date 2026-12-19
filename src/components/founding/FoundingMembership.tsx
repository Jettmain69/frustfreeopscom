import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/auth-context";
import { useFoundingStatus } from "@/hooks/use-community-stats";
import { BENEFITS, cardDetails, ROLE_LABEL, STATUS_LABEL } from "@/lib/founding";
import { MembershipCard } from "./MembershipCard";
import { MembershipButtons, MembershipDialog, type CardView } from "./MembershipActions";

const day = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));

/** Settings → Founding Membership. Shown only to someone who holds a membership (active or suspended); everyone else sees nothing here. */
export function FoundingMembership() {
  const { user } = useAuth();
  const status = useFoundingStatus(user?.id).data;
  const [view, setView] = useState<CardView>(null);
  if (!status?.code || !status.role || !status.awarded_at || status.status === "revoked") return null;
  const details = cardDetails(status, status.role), awardedOn = day(status.awarded_at), features = status.features ?? [];
  const active = status.status === "active";
  return (
    <section id="founding-membership" className="mt-8 scroll-mt-24 border-y border-border py-6" aria-labelledby="founding-membership-heading">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="founding-membership-heading" className="text-xl font-semibold">Founding Membership</h2><Badge variant={active ? "default" : "outline"}>{STATUS_LABEL[status.status ?? "active"]}</Badge></div>
      <p className="mt-1 text-sm text-muted-foreground">{active ? "You are one of the first 1,000 members of FrustFreeOps. Your number is yours for the lifetime of this account." : "Your membership is on hold, so its badge and early access are paused. Your number is kept for you."}</p>
      <div className="mt-6 grid gap-8 md:grid-cols-[minmax(0,5fr)_minmax(0,4fr)] md:items-start">
        <MembershipCard details={details} status={status.status} awardedOn={awardedOn} />
        <div className="min-w-0">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <div><dt className="text-muted-foreground">Membership number</dt><dd className="mt-0.5 font-semibold tabular-nums">{status.code}</dd></div>
            <div><dt className="text-muted-foreground">Membership role</dt><dd className="mt-0.5 font-semibold">{ROLE_LABEL[status.role]}</dd></div>
            <div><dt className="text-muted-foreground">Date awarded</dt><dd className="mt-0.5 font-semibold">{awardedOn}</dd></div>
            <div><dt className="text-muted-foreground">Status</dt><dd className="mt-0.5 font-semibold">{STATUS_LABEL[status.status ?? "active"]}</dd></div>
          </dl>
          <h3 className="mt-6 text-sm font-semibold">Founding member benefits</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">{BENEFITS.map(b => <li key={b}>{b}</li>)}</ul>
          <h3 className="mt-6 text-sm font-semibold">Available early access features</h3>
          {features.length ? <ul className="mt-2 space-y-2">{features.map(f => <li key={f.key} className="text-sm"><span className="font-medium">{f.name}</span><Badge variant="outline" className="ml-2 border-primary/60 text-primary">Early Access</Badge>{f.description && <p className="mt-0.5 text-muted-foreground">{f.description}</p>}</li>)}</ul>
            : <p className="mt-2 text-sm text-muted-foreground">{active ? "No early access features are open yet. They will appear here as they are released to founding members." : "Early access is paused while your membership is on hold."}</p>}
        </div>
      </div>
      {active && <MembershipButtons onOpen={setView} className="mt-6 flex flex-wrap gap-2" />}
      <MembershipDialog view={view} onClose={() => setView(null)} details={details} status={status.status} awardedOn={awardedOn} />
    </section>
  );
}
