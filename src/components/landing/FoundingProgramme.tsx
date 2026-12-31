import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/auth-context";
import { useCommunityStats, useFoundingStatus } from "@/hooks/use-community-stats";
import { BENEFITS, campaignView, cardDetails, formatCount, homepageStage, joinCta, memberAction, QUALIFY_NOTES, QUALIFY_STEPS, roleAvailability, type FoundingRole } from "@/lib/founding";
import { MembershipCard } from "@/components/founding/MembershipCard";
import { CommunityStats } from "./CommunityStats";

const ROLES: { role: FoundingRole; label: string }[] = [{ role: "client", label: "I'm Hiring" }, { role: "worker", label: "I'm Freelancing" }];
const HOMEPAGE_BENEFITS = ["Personalized digital membership card", ...BENEFITS.slice(1)];

/**
 * Homepage: the Founding 1,000 invitation with the interactive membership card. Choosing a role only changes the preview
 * and the registration link; nothing is saved or reserved. Once the programme is complete it gives way to the community totals.
 */
export function FoundingProgramme({ onSample, onRegister }: { onSample: () => void; onRegister: (role?: FoundingRole) => void }) {
  const { user } = useAuth();
  const { stats, failed, live } = useCommunityStats();
  const status = useFoundingStatus(user?.id).data;
  const [picked, setPicked] = useState<FoundingRole>("client");
  const [qualify, setQualify] = useState(false);
  const view = campaignView(stats?.campaign);
  if ((stats && !view.open) || failed) return <CommunityStats stats={stats} failed={failed} live={live} status={status} onSample={onSample} onRegister={onRegister} />;

  const signedIn = Boolean(user);
  const role = signedIn ? status?.role ?? picked : picked;
  const details = cardDetails(status, role), stage = homepageStage(view.awarded);
  const join = joinCta(role), mine = memberAction(status);
  const holder = !details.preview;
  return (
    <section id="founding-members" aria-labelledby="founding-heading" className="surface-dark scroll-mt-16 overflow-hidden border-b border-border">
      <div className="container grid items-center gap-x-12 gap-y-8 px-6 py-16 lg:grid-cols-2 lg:py-20">
        <div className="min-w-0 text-center lg:col-start-1 lg:row-start-1 lg:self-end lg:text-left">
          <p className="text-sm font-bold uppercase italic tracking-[0.14em] text-primary">Founding Members</p>
          <h2 id="founding-heading" className="mt-4 text-4xl font-bold leading-tight sm:text-5xl">Be one of the <span className="text-primary">first 1,000.</span></h2>
          <p className="mt-3 text-sm font-medium text-foreground">Free to join · Commission only · Launching 1 January 2027</p>
          <p className="mx-auto mt-4 max-w-xl text-lg leading-7 text-muted-foreground lg:mx-0">Join FrustFreeOps early and unlock a personalized membership card, a permanent Founding Member badge and early access to selected features.</p>
          <p className="mt-3 text-sm font-medium text-foreground">500 Clients · 500 Freelancers</p>
        </div>
        <div className="mx-auto w-full max-w-md min-w-0 sm:max-w-lg lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-w-xl">
          <MembershipCard details={details} status={status?.status} benefits={HOMEPAGE_BENEFITS} />
          <p className="mt-1 text-center text-sm italic text-muted-foreground">{holder ? "Your Founding Member card" : "Membership card preview"}</p>
        </div>
        <div className="min-w-0 text-center lg:col-start-1 lg:row-start-2 lg:self-start lg:text-left">
          {!signedIn && <div role="group" aria-label="Choose how you will use FrustFreeOps" className="mx-auto grid max-w-md grid-cols-2 rounded-xl border border-border bg-card/60 lg:mx-0">
            {ROLES.map(r => <button key={r.role} type="button" aria-pressed={picked === r.role} onClick={() => setPicked(r.role)}
              className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border px-3 text-base font-semibold italic transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${picked === r.role ? "border-primary bg-background text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
              {r.label}{picked === r.role && <Check className="h-4 w-4 text-primary" aria-hidden="true" />}</button>)}
          </div>}
          {stats && !holder && <p className="mt-4 text-sm text-muted-foreground" aria-live="polite">{roleAvailability(view, role)}</p>}
          <div className="mt-6 flex flex-col items-center gap-x-8 gap-y-4 sm:flex-row sm:justify-center lg:justify-start">
            {signedIn
              ? <Button asChild size="lg" className="px-8 text-base"><Link to={mine.to}>{mine.label} <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link></Button>
              : <Button asChild size="lg" className="px-8 text-base"><Link to={join.to} onClick={() => onRegister(role)}>{join.label} <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link></Button>}
            <button type="button" onClick={() => setQualify(true)} className="text-base font-medium text-foreground underline underline-offset-4 hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">How to qualify</button>
          </div>
          {stage !== "card" && <div className="mx-auto mt-8 max-w-md lg:mx-0">
            <div role="progressbar" aria-label="Founding memberships awarded" aria-valuemin={0} aria-valuemax={view.total} aria-valuenow={view.awarded} className="h-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${view.percent}%` }} /></div>
            <p className="mt-2 text-sm text-muted-foreground"><span className="font-medium text-foreground">{formatCount(view.awarded)} of {formatCount(view.total)}</span> founding memberships awarded.</p>
          </div>}
          {stage === "stats" && stats && <dl className="mx-auto mt-6 grid max-w-md grid-cols-3 divide-x divide-border text-center lg:mx-0">
            {[["Clients", stats.clients], ["Freelancers", stats.freelancers], ["Projects completed", stats.projects]].map(([name, value]) => <div key={name} className="px-2"><dd className="text-2xl font-bold tabular-nums text-primary">{formatCount(Number(value))}</dd><dt className="mt-1 text-xs text-muted-foreground">{name}</dt></div>)}
          </dl>}
        </div>
      </div>
      <Dialog open={qualify} onOpenChange={setQualify}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>How to become a Founding Member</DialogTitle><DialogDescription>Free, and separate from the Free and Pro plans.</DialogDescription></DialogHeader>
          <ol className="space-y-3">{QUALIFY_STEPS.map((step, i) => <li key={step} className="flex gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-primary">{i + 1}</span><span className="pt-0.5">{step}</span></li>)}</ol>
          {QUALIFY_NOTES.map(note => <p key={note} className="text-sm leading-6 text-muted-foreground">{note}</p>)}
          {signedIn
            ? <Button asChild><Link to={mine.to} onClick={() => setQualify(false)}>{mine.label} <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link></Button>
            : <Button asChild><Link to={join.to} onClick={() => onRegister(role)}>{join.label} <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link></Button>}
        </DialogContent>
      </Dialog>
    </section>
  );
}
