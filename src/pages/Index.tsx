import { Suspense, lazy, useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowRight, Briefcase, CheckCircle2, ClipboardList, Code2, Coins, CreditCard, Database, Globe2, Headphones, Languages, Layers, LifeBuoy, ListChecks, Palette, PenLine, Play, Search, Target, UserRound, UserRoundCheck, Users, WalletCards, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SEO } from "@/components/SEO";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { HOMEPAGE_DESCRIPTION, HOMEPAGE_FAQS, HOMEPAGE_TITLE, homepageStructuredData } from "@/lib/homepage-seo";
import { Header } from "@/components/landing/Header";
import { Footer } from "@/components/landing/Footer";
import { FoundingProgramme } from "@/components/landing/FoundingProgramme";
import { HowItWorksVideo } from "@/components/landing/HowItWorksVideo";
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

const Index = () => {
  const { user, role, teamRole } = useAuth();
  const { data } = usePublicExplore();
  const [demo, setDemo] = useState(0);
  const navigate = useNavigate();
  useEffect(() => { captureAttribution(window.location.search); track("homepage_view"); }, []);
  // Back from confirming an email or signing in: continue what the visitor set out to do.
  const resume = user && role && !teamRole ? intentDestination(loadIntent(), role) : null;
  if (resume) return <Navigate to={resume} replace />;
  const globeOn = data?.enabled === true, reduced = typeof window !== "undefined" && (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
  // The labelled sample journey on the hero globe; without the globe, the public Connecting page.
  const sample = () => { if (!globeOn) { navigate("/explore"); return; } setDemo(n => n + 1); document.getElementById("hero-globe")?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" }); };
  const post = () => { saveIntent({ role: "client" }); track("post_task_cta_clicked", "client"); if (!user) track("registration_started", "client"); };
  const work = () => { saveIntent({ role: "worker" }); track("find_work_cta_clicked", "worker"); if (!user) track("registration_started", "worker"); };
  return (
  <main className="public-theme min-h-screen bg-background pb-[calc(5rem+env(safe-area-inset-bottom))] text-foreground sm:pb-0">
    <SEO title={HOMEPAGE_TITLE} description={HOMEPAGE_DESCRIPTION} path="/" jsonLd={homepageStructuredData(clientSteps, workerSteps, popularCategories)} />
    <Header />
    <section id="hero" className="connect-stage surface-dark relative scroll-mt-16 overflow-hidden">
      {globeOn && <CosmicBackground effects motion={!reduced} />}
      <div className="container relative grid items-center gap-6 px-6 pb-10 pt-24 lg:min-h-[min(100dvh,52rem)] lg:grid-cols-[minmax(0,6fr)_minmax(0,7fr)] lg:gap-2 lg:pb-12 lg:pt-24">
        <div className="relative z-10 text-center lg:text-left">
          <p className="text-sm font-semibold uppercase tracking-wide text-primary">Hire a professional. Find paid work.</p>
          <h1 className="mt-4 text-4xl font-bold leading-[1.06] sm:text-5xl lg:text-[3.25rem] xl:text-6xl 2xl:text-7xl"><span>Connecting Intent</span><br /><span className="text-primary">with Impact</span></h1>
          <p className="mx-auto mt-5 max-w-xl text-lg leading-7 text-muted-foreground lg:mx-0">Post a project and compare interested professionals, or explore projects that match your skills.</p>
          <p className="mt-4 text-sm font-medium text-primary">Now live — founding spots open now.</p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
            <Button asChild size="lg" className="px-4 text-sm xl:text-base"><Link to="/auth?mode=signup&role=client" onClick={post}>Post a Task — It’s Free <ArrowRight className="h-4 w-4" /></Link></Button>
            <Button asChild size="lg" variant="outline" className="px-4 text-sm xl:text-base"><Link to="/auth?mode=signup&role=worker" onClick={work}>Find Work — Join Free <Search className="h-4 w-4" /></Link></Button>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">Free to join · No card required · Commission only</p>
          <a href="#overview" className="mx-auto mt-4 inline-flex items-center gap-2 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary lg:mx-0"><Play className="h-3.5 w-3.5" aria-hidden="true" />Watch 45s overview</a>
          {globeOn && <button type="button" className="group mx-auto mt-6 flex items-center gap-3 text-base font-medium text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary lg:mx-0" onClick={sample}><span className="flex h-10 w-10 items-center justify-center rounded-full border border-foreground/70 transition-colors group-hover:border-primary group-hover:text-primary"><Play className="h-4 w-4 fill-current" aria-hidden="true" /></span>Watch a sample project</button>}
        </div>
        {globeOn && <div id="hero-globe" className="relative mx-auto w-full max-w-[42rem] sm:h-[30rem] lg:-mr-6 lg:h-[42rem] lg:max-w-none xl:-mr-10">
          <Suspense fallback={<div className="absolute inset-0 flex items-center justify-center"><div className="connect-orb" aria-hidden="true" /></div>}><HomeGlobe demo={demo} /></Suspense>
        </div>}
      </div>
    </section>
    <section id="overview" aria-labelledby="overview-heading" className="scroll-mt-20 border-t border-border">
      <div className="container px-6 py-12 sm:py-16">
        <h2 id="overview-heading" className="mb-6 text-center text-2xl font-semibold sm:text-3xl">See how FrustFreeOps works.</h2>
        <HowItWorksVideo />
        <p className="mx-auto mt-6 max-w-3xl text-center text-sm leading-7 text-muted-foreground sm:text-base">Brief → Blueprint → Payment → Work → Approve → Withdrawals</p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild size="lg" className="px-6 text-base"><Link to="/auth?mode=signup&role=client" onClick={post}>Post a Task — It’s Free <ArrowRight className="h-4 w-4" /></Link></Button>
          <Button asChild size="lg" variant="outline" className="px-6 text-base"><Link to="/auth?mode=signup&role=worker" onClick={work}>Find Work — Join Free <Search className="h-4 w-4" /></Link></Button>
        </div>
      </div>
    </section>
    <section aria-labelledby="trust-heading" className="border-y border-border bg-muted/40">
      <div className="container px-6 py-14">
        <h2 id="trust-heading" className="text-center text-2xl font-semibold">Everything a project needs, in one workspace</h2>
        <ul className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-5">{trustPoints.map(item => <li key={item.title} className="text-center"><span className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><item.icon className="h-5 w-5" aria-hidden="true" /></span><p className="mt-3 font-semibold">{item.title}</p><p className="mt-2 text-sm leading-6 text-muted-foreground">{item.text}</p></li>)}</ul>
      </div>
    </section>
    <FoundingProgramme onSample={sample} onRegister={r => { if (r) saveIntent({ role: r }); track("registration_started", r); }} />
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
        <div id="project-blueprint" className="blueprint-shine mt-16 scroll-mt-24 rounded-lg border border-primary/20 bg-gradient-to-br from-foreground/10 via-card/40 to-primary/5 p-6 shadow-lg shadow-background/30 ring-1 ring-inset ring-foreground/5 backdrop-blur-xl md:flex md:items-center md:justify-between md:gap-10">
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
    <section id="about" aria-labelledby="about-heading" className="surface-dark relative isolate scroll-mt-16 overflow-hidden border-t border-border bg-background">
      <div aria-hidden="true" className="pointer-events-none absolute right-0 top-0 h-72 w-72 rounded-full bg-primary/15 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 h-80 w-80 rounded-full bg-primary/10 blur-3xl" />
      <div className="container relative px-6 py-20">
        <h2 id="about-heading" className="text-center text-3xl font-semibold md:text-4xl lg:text-5xl">A Better Way to Get Work Done.</h2>
        <div className="mt-12 grid gap-6 md:mt-16 md:grid-cols-2 lg:gap-8">
          <div className="flex flex-col gap-6 rounded-2xl border border-primary/70 bg-gradient-to-br from-primary/10 via-card/40 to-background/70 p-6 shadow-[inset_0_1px_24px_hsl(var(--primary)/0.12)] backdrop-blur-xl sm:flex-row lg:p-8">
            <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Briefcase className="h-10 w-10" aria-hidden="true" /></span>
            <div><h3 className="text-lg font-bold uppercase text-primary">For Clients</h3><p className="mt-3 text-base leading-7 text-foreground/90 lg:text-lg">Post your requirements, define your budget and deadline, and connect with independent professionals. Use a structured project blueprint to keep expectations and deliverables clear.</p></div>
          </div>
          <div className="flex flex-col gap-6 rounded-2xl border border-primary/70 bg-gradient-to-br from-primary/10 via-card/40 to-background/70 p-6 shadow-[inset_0_1px_24px_hsl(var(--primary)/0.12)] backdrop-blur-xl sm:flex-row lg:p-8">
            <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"><UserRound className="h-10 w-10" aria-hidden="true" /></span>
            <div><h3 className="text-lg font-bold uppercase text-primary">For Professionals</h3><p className="mt-3 text-base leading-7 text-foreground/90 lg:text-lg">Discover relevant projects, showcase your expertise, and complete meaningful work. Build your professional reputation through genuine client feedback.</p></div>
          </div>
        </div>
        <div className="mt-8 grid rounded-2xl border border-primary/70 bg-gradient-to-br from-primary/10 via-card/40 to-background/70 p-6 shadow-[inset_0_1px_24px_hsl(var(--primary)/0.12)] backdrop-blur-xl md:grid-cols-2 lg:mt-10 lg:p-8">
          <div className="flex gap-5 border-b border-primary/10 pb-6 md:border-b-0 md:border-r md:pb-0 md:pr-8">
            <Layers className="mt-1 h-12 w-12 shrink-0 text-primary" aria-hidden="true" />
            <div className="border-l border-primary/15 pl-5"><h3 className="text-lg font-semibold lg:text-xl">Project Blueprint &amp; Milestones</h3><p className="mt-2 leading-7 text-muted-foreground">Every project includes a structured milestone plan for clear scope, progress tracking, and project assessment.</p></div>
          </div>
          <div className="flex gap-5 pt-6 md:pl-8 md:pt-0">
            <CreditCard className="mt-1 h-12 w-12 shrink-0 text-primary" aria-hidden="true" />
            <div><h3 className="text-lg font-semibold lg:text-xl">Payment Process</h3><p className="mt-2 leading-7 text-muted-foreground">Milestones are for planning and tracking only.<br />Payment is released based on the overall project completion process.</p></div>
          </div>
        </div>
      </div>
    </section>
    <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-20 border-t border-border">
      <div className="container max-w-3xl px-6 py-16">
        <h2 id="faq-heading" className="text-center text-3xl font-semibold">Frequently Asked Questions</h2>
        <p className="mt-3 text-center text-muted-foreground">A few essentials before you post a project or find paid work.</p>
        <Accordion type="multiple" className="mt-8">
          {HOMEPAGE_FAQS.map(faq => <AccordionItem key={faq.question} value={faq.question}>
            <AccordionTrigger className="gap-4 text-left">{faq.question}</AccordionTrigger>
            <AccordionContent className="leading-7 text-muted-foreground">{faq.answer}</AccordionContent>
          </AccordionItem>)}
        </Accordion>
      </div>
    </section>
    <section aria-labelledby="join-heading" className="surface-dark hero-dark border-t border-border">
      <div className="container px-6 py-20 text-center">
        <h2 id="join-heading" className="text-3xl font-semibold md:text-4xl">Ready to make your first connection?</h2>
        <p className="mx-auto mt-4 max-w-xl text-muted-foreground">Create a free account, then post a project or explore projects that match your skills.</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild size="lg" className="px-6 text-base"><Link to="/auth?mode=signup&role=client" onClick={post}>Post a Task — It’s Free <ArrowRight className="h-4 w-4" /></Link></Button>
          <Button asChild size="lg" variant="outline" className="px-6 text-base"><Link to="/auth?mode=signup&role=worker" onClick={work}>Find Work — Join Free <Search className="h-4 w-4" /></Link></Button>
        </div>
      </div>
    </section>
    <Footer />
    <nav aria-label="Quick signup" className="surface-dark fixed inset-x-0 bottom-0 z-40 grid grid-cols-2 gap-2 border-t border-border bg-background/95 px-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-md sm:hidden">
      <Button asChild className="h-auto min-h-12 whitespace-normal px-2 py-2 text-center text-sm leading-5"><Link to="/auth?mode=signup&role=client" onClick={post}>Post a Task — It’s Free</Link></Button>
      <Button asChild variant="outline" className="h-auto min-h-12 whitespace-normal px-2 py-2 text-center text-sm leading-5"><Link to="/auth?mode=signup&role=worker" onClick={work}>Find Work — Join Free</Link></Button>
    </nav>
  </main>
  );
};
export default Index;
