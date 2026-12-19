import { Suspense, lazy, useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { ArrowRight, Briefcase, CheckCircle2, ClipboardList, Code2, Coins, Database, Globe2, Headphones, Languages, LifeBuoy, ListChecks, Palette, PenLine, Play, Search, Target, UserRoundCheck, Users, WalletCards, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SEO } from "@/components/SEO";
import { Header } from "@/components/landing/Header";
import { Footer } from "@/components/landing/Footer";
import { CosmicBackground } from "@/components/connecting/CosmicBackground";
import { useAuth } from "@/contexts/auth-context";
import { usePublicExplore } from "@/hooks/use-public-explore";
import { intentDestination, loadIntent, saveIntent } from "@/lib/intent";
import { captureAttribution, track } from "@/lib/funnel";

// The 3D globe arrives in its own download; the headline and buttons never wait for it.
const HomeGlobe = lazy(() => import("@/components/connecting/HomeGlobe"));

const clientSteps = [
  { icon: ClipboardList, title: "Post Your Project", text: "Describe your project, choose a category, and set your budget and deadline. Pay securely and it goes live straight away." },
  { icon: Zap, title: "Choose a Professional", text: "Interested professionals share their profile, past work, and ratings. Accept the one you want." },
  { icon: CheckCircle2, title: "Review & Approve", text: "Approve the deliverables, request a revision, or raise a dispute if needed." },
];
const workerSteps = [
  { icon: Search, title: "Explore Projects", text: "Browse open projects by category, price, and deadline. Choose work that suits your skills." },
  { icon: Briefcase, title: "Get Selected & Deliver", text: "Once a client selects you, complete the work and submit your deliverables before the timer ends." },
  { icon: Coins, title: "Build Your Reputation", text: "Earn when your work is approved and build your reputation with client ratings. No job applications." },
];

const popularCategories = [
  { icon: Palette, name: "Web Design" },
  { icon: Code2, name: "Development" },
  { icon: PenLine, name: "Content Writing" },
  { icon: Headphones, name: "Customer Support" },
  { icon: Database, name: "Data & Admin" },
  { icon: Search, name: "Research & Analysis" },
  { icon: Languages, name: "Translation" },
  { icon: UserRoundCheck, name: "Virtual Assistance" },
];

const blueprintPoints = [
  { icon: Target, name: "Defined Scope" },
  { icon: ListChecks, name: "Progress Tracking" },
  { icon: CheckCircle2, name: "Clear Expectations" },
];

// Only what the marketplace really does today.
const trustPoints = [
  { icon: Users, title: "Review interested professionals", text: "See each professional's profile, past work, and ratings before you accept anyone." },
  { icon: ListChecks, title: "Track project milestones", text: "Follow each project phase by phase, from the first step to final delivery." },
  { icon: WalletCards, title: "Manage payments in one workspace", text: "Project payments, earnings, and withdrawals are handled in one place." },
  { icon: LifeBuoy, title: "Access dispute support", text: "If something goes wrong, raise a dispute and our team will review it with both sides." },
  { icon: Globe2, title: "Connect locally and internationally", text: "Work with people in your own country or around the world." },
];
const feeTiers = [["Under $20", "10% (minimum $1)"], ["$20 to $100", "8%"], ["$100 to $500", "6%"], ["$500 and above", "5%"]];
const STAT_LABELS = { countries: "Countries connected", open: "Open public projects", completed: "Completed projects" } as const;

const Index = () => {
  const { user, role, teamRole } = useAuth();
  const { data } = usePublicExplore();
  const [demo, setDemo] = useState(0);
  useEffect(() => { captureAttribution(window.location.search); track("homepage_view"); }, []);
  // Back from confirming an email or signing in: continue what the visitor set out to do.
  const resume = user && role && !teamRole ? intentDestination(loadIntent(), role) : null;
  if (resume) return <Navigate to={resume} replace />;
  const globeOn = data?.enabled === true, reduced = typeof window !== "undefined" && (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
  const stats = (Object.keys(STAT_LABELS) as (keyof typeof STAT_LABELS)[]).filter(k => typeof data?.stats?.[k] === "number");
  const post = () => { saveIntent({ role: "client" }); track("post_task_cta_clicked", "client"); if (!user) track("registration_started", "client"); };
  const work = () => { saveIntent({ role: "worker" }); track("find_work_cta_clicked", "worker"); if (!user) track("registration_started", "worker"); };
  return (
  <main className="public-theme min-h-screen bg-background text-foreground">
    <SEO title="FrustFreeOps | Hire a Freelancer. Find Paid Work." description="Post a task and compare interested freelancers, or explore projects that match your skills on the FrustFreeOps task marketplace. No monthly retainers." path="/" />
    <Header />
    <section id="hero" className="connect-stage surface-dark relative scroll-mt-16 overflow-hidden">
      {globeOn && <CosmicBackground effects motion={!reduced} />}
      <div className="container relative grid items-center gap-6 px-6 pb-10 pt-24 lg:min-h-[min(100dvh,52rem)] lg:grid-cols-[minmax(0,6fr)_minmax(0,7fr)] lg:gap-2 lg:pb-12 lg:pt-24">
        <div className="relative z-10 text-center lg:text-left">
          <p className="text-sm font-semibold uppercase tracking-wide text-primary">Connecting Intent with Impact</p>
          <h1 className="mt-4 text-4xl font-bold leading-[1.06] sm:text-5xl lg:text-[3.25rem] xl:text-6xl 2xl:text-7xl"><span className="lg:whitespace-nowrap">Hire a freelancer.</span><br /><span className="text-primary lg:whitespace-nowrap">Find paid work.</span></h1>
          <p className="mx-auto mt-5 max-w-xl text-lg leading-7 text-muted-foreground lg:mx-0">Post a project and compare interested professionals, or explore projects that match your skills.</p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
            <Button asChild size="lg" className="px-8 text-base"><Link to="/auth?mode=signup&role=client" onClick={post}>Post a Task <ArrowRight className="h-4 w-4" /></Link></Button>
            <Button asChild size="lg" variant="outline" className="px-8 text-base"><Link to="/auth?mode=signup&role=worker" onClick={work}>Find Work <Search className="h-4 w-4" /></Link></Button>
          </div>
          {globeOn && <button type="button" className="group mx-auto mt-6 flex items-center gap-3 text-base font-medium text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary lg:mx-0" onClick={() => { setDemo(n => n + 1); document.getElementById("hero-globe")?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "nearest" }); }}><span className="flex h-10 w-10 items-center justify-center rounded-full border border-foreground/70 transition-colors group-hover:border-primary group-hover:text-primary"><Play className="h-4 w-4 fill-current" aria-hidden="true" /></span>Watch a sample project</button>}
        </div>
        {globeOn && <div id="hero-globe" className="relative mx-auto h-[23rem] w-full max-w-[42rem] sm:h-[30rem] lg:-mr-6 lg:h-[42rem] lg:max-w-none xl:-mr-10">
          <Suspense fallback={<div className="absolute inset-0 flex items-center justify-center"><div className="connect-orb" aria-hidden="true" /></div>}><HomeGlobe demo={demo} /></Suspense>
        </div>}
      </div>
    </section>
    <section aria-labelledby="trust-heading" className="border-y border-border bg-muted/40">
      <div className="container px-6 py-14">
        <h2 id="trust-heading" className="text-center text-2xl font-semibold">Everything a project needs, in one workspace</h2>
        <ul className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-5">{trustPoints.map(item => <li key={item.title} className="text-center"><span className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><item.icon className="h-5 w-5" aria-hidden="true" /></span><p className="mt-3 font-semibold">{item.title}</p><p className="mt-2 text-sm leading-6 text-muted-foreground">{item.text}</p></li>)}</ul>
        {/* Real totals only, and only once they are large enough to mean something. */}
        {stats.length > 0 && <dl className="mx-auto mt-12 flex max-w-3xl flex-wrap justify-center gap-x-14 gap-y-6 border-t border-border pt-8">{stats.map(k => <div key={k} className="text-center"><dd className="text-3xl font-semibold tabular-nums text-primary">{data!.stats[k]}</dd><dt className="mt-1 text-sm text-muted-foreground">{STAT_LABELS[k]}</dt></div>)}</dl>}
      </div>
    </section>
    <section id="how-it-works" className="scroll-mt-16">
      <div className="container px-6 py-20">
        <h2 className="mb-12 text-center text-3xl font-semibold">One marketplace. Two ways to get moving.</h2>
        <div className="grid gap-12 md:grid-cols-2 md:gap-16">
          {[
            { id: "for-clients", label: "For clients", heading: "Get the Right Work Done.", intro: "Post your project, connect with skilled professionals, and receive quality deliverables.", steps: clientSteps, cta: "Post a Task", to: "/auth?mode=signup&role=client", go: post },
            { id: "for-freelancers", label: "For professionals", heading: "Turn Your Skills into Opportunities.", intro: "Find relevant projects, complete meaningful work, and build your professional reputation.", steps: workerSteps, cta: "Find Work", to: "/auth?mode=signup&role=worker", go: work },
          ].map(col => <div key={col.label} id={col.id} className="min-w-0 scroll-mt-24">
            <p className="text-sm font-semibold uppercase text-primary">{col.label}</p><h3 className="mt-2 text-2xl font-semibold">{col.heading}</h3><p className="mt-2 text-muted-foreground">{col.intro}</p>
            <ol className="mt-6 space-y-6">{col.steps.map(step => <li key={step.title} className="flex gap-4"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><step.icon className="h-5 w-5" /></span><div className="min-w-0"><p className="font-semibold">{step.title}</p><p className="mt-1 text-sm leading-6 text-muted-foreground">{step.text}</p></div></li>)}</ol>
            <Button asChild variant="outline" className="mt-8"><Link to={col.to} onClick={col.go}>{col.cta}<ArrowRight /></Link></Button>
          </div>)}
        </div>
        <div id="project-blueprint" className="mt-16 scroll-mt-24 rounded-lg border border-border bg-card p-6 md:flex md:items-center md:justify-between md:gap-10">
          <div className="min-w-0"><p className="text-sm font-semibold uppercase text-primary">Key advantage</p><h3 className="mt-2 text-2xl font-semibold">AI-Powered Project Blueprint</h3><p className="mt-2 text-muted-foreground">A structured plan with clear milestones and deliverables.</p></div>
          <ul className="mt-6 grid shrink-0 gap-4 sm:grid-cols-3 md:mt-0 md:gap-6">{blueprintPoints.map(point => <li key={point.name} className="flex items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><point.icon className="h-5 w-5" aria-hidden="true" /></span><span className="font-medium">{point.name}</span></li>)}</ul>
        </div>
      </div>
    </section>
    <section id="categories" aria-labelledby="categories-heading" className="scroll-mt-16 border-t border-border bg-muted/40">
      <div className="container px-6 py-20">
        <div className="mx-auto max-w-2xl text-center"><h2 id="categories-heading" className="text-3xl font-semibold">Explore Popular Categories</h2><p className="mt-3 text-muted-foreground">Find the right skills for your next project or discover opportunities that match your expertise.</p></div>
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{popularCategories.map(c => <li key={c.name} className="flex items-center gap-4 rounded-lg border border-border bg-card p-5 transition-colors hover:border-primary/50"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><c.icon className="h-5 w-5" aria-hidden="true" /></span><span className="font-medium">{c.name}</span></li>)}</ul>
      </div>
    </section>
    <section id="pricing" aria-labelledby="pricing-heading" className="scroll-mt-16 border-t border-border bg-muted/40">
      <div className="container px-6 py-20">
        <div className="mx-auto max-w-2xl text-center"><h2 id="pricing-heading" className="text-3xl font-semibold">Pricing</h2><p className="mt-3 text-muted-foreground">Joining is free. A service fee applies only when a project is paid for, and it depends on the project price. All amounts are in US dollars.</p></div>
        <div className="mx-auto mt-10 max-w-2xl overflow-hidden rounded-lg border border-border bg-card">
          <table className="w-full text-left text-sm"><thead><tr className="border-b border-border"><th scope="col" className="px-5 py-3 font-semibold">Project price</th><th scope="col" className="px-5 py-3 font-semibold">Service fee (each side)</th></tr></thead>
            <tbody>{feeTiers.map(([price, fee]) => <tr key={price} className="border-b border-border last:border-0"><td className="px-5 py-3">{price}</td><td className="px-5 py-3 tabular-nums">{fee}</td></tr>)}</tbody></table>
        </div>
        <p className="mx-auto mt-5 max-w-2xl text-center text-sm text-muted-foreground">Clients pay the fee on top of the project price. Professionals have their fee deducted from their earnings. Client Pro is optional at $97 per month.</p>
      </div>
    </section>
    <section id="about" aria-labelledby="about-heading" className="scroll-mt-16 border-t border-border">
      <div className="container px-6 py-20">
        <h2 id="about-heading" className="text-center text-3xl font-semibold">About FrustFreeOps</h2>
        <div className="mx-auto mt-12 grid max-w-5xl gap-6 md:grid-cols-2">
          <div className="rounded-lg border border-border bg-card p-6"><h3 className="text-lg font-semibold">Posting a project</h3><p className="mt-3 leading-7 text-muted-foreground">Post your project with a short description, your price, and a deadline. Pay securely and your project goes live straight away, with no waiting for approval. When a professional shows interest, review their profile, past work, and ratings, then accept or decline before any work starts.</p></div>
          <div className="rounded-lg border border-border bg-card p-6"><h3 className="text-lg font-semibold">Finding work</h3><p className="mt-3 leading-7 text-muted-foreground">Browse open projects that match your skills and show your interest. Clients review your profile, so add a picture, a bio, and your skills. Once a client accepts you, complete the work before the timer ends, submit it for review, and get paid when it is approved.</p></div>
        </div>
      </div>
    </section>
    <section aria-labelledby="join-heading" className="surface-dark hero-dark border-t border-border">
      <div className="container px-6 py-20 text-center">
        <h2 id="join-heading" className="text-3xl font-semibold md:text-4xl">Ready to make your first connection?</h2>
        <p className="mx-auto mt-4 max-w-xl text-muted-foreground">Create a free account, then post a project or explore projects that match your skills.</p>
        <Button asChild size="lg" className="mt-8 px-10 text-base"><Link to="/auth?mode=signup" onClick={() => { if (!user) track("registration_started"); }}>Join FrustFreeOps <ArrowRight className="h-4 w-4" /></Link></Button>
      </div>
    </section>
    <Footer />
  </main>
  );
};
export default Index;
