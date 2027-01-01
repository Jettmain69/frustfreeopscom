import { UserRound } from "lucide-react";
import kaveendraPhoto from "@/assets/kaveendra-joshi.jpg.asset.json";
import dhruvaPhoto from "@/assets/dhruva-naik.jpg.asset.json";

// Add a `photo` to a member once their picture is supplied; until then a placeholder is shown.
const team: { name: string; role: string; bio: string; photo?: string; photoPosition?: string }[] = [
  { name: "Kaveendra Joshi", role: "Research Support", photo: kaveendraPhoto.url, bio: "Kaveendra studies how clients and professionals actually get work done: the market, the day-to-day workflows and what people ask for most. Those findings shape which features we build next, so every improvement to FrustFreeOps starts from a real need rather than a guess." },
  { name: "Dhruva Naik", role: "Product Tester", photo: dhruvaPhoto.url, photoPosition: "50% 70%", bio: "Dhruva tests every part of FrustFreeOps end to end before it reaches you, from posting a task to getting paid out. By hunting down the edge cases and confirming payouts work as promised, he keeps the platform dependable as it grows." },
];

/** Meet the Team, shown on the About page under the founder. */
export function TeamSection() {
  return <section aria-labelledby="team-heading" className="border-t border-border">
    <div className="container px-6 py-16">
      <p className="text-sm font-semibold uppercase text-primary">Meet the Team</p>
      <h2 id="team-heading" className="mt-3 text-3xl">The people helping FrustFreeOps grow</h2>
      <ul className="mt-8 grid gap-6 md:grid-cols-2">{team.map(m => <li key={m.name} className="flex flex-col gap-5 rounded-lg border border-border bg-card p-6 sm:flex-row">
        {m.photo
          ? <img src={m.photo} alt={m.name} loading="lazy" style={m.photoPosition ? { objectPosition: m.photoPosition } : undefined} className="h-24 w-24 shrink-0 rounded-full object-cover object-top" />
          : <div role="img" aria-label={`Photo of ${m.name} coming soon`} className="flex h-24 w-24 shrink-0 flex-col items-center justify-center gap-1 rounded-full border-2 border-dashed border-border bg-muted/50 text-muted-foreground"><UserRound className="h-7 w-7" aria-hidden="true" /><span className="text-[10px] font-medium uppercase tracking-wide">Photo soon</span></div>}
        <div className="min-w-0"><p className="text-lg font-semibold">{m.name}</p><p className="text-sm font-medium text-primary">{m.role}</p><p className="mt-3 text-sm leading-6 text-muted-foreground">{m.bio}</p></div>
      </li>)}</ul>
    </div>
  </section>;
}
