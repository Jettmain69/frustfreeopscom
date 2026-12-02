import { Link } from "react-router-dom";
import { ArrowRight, Briefcase, CheckCircle2, ClipboardList, Coins, Database, Headphones, Languages, Palette, PenLine, Search, UserRound, UserRoundCheck, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SEO } from "@/components/SEO";
import { Header } from "@/components/landing/Header";
import { Footer } from "@/components/landing/Footer";
import { PlansOutline } from "@/components/PlansOutline";
import { HomeProPromotion } from "@/components/HomeProPromotion";
import logoIcon from "@/assets/logo-icon.svg";

const clientSteps = [
  { icon: ClipboardList, title: "Post what you need", text: "Describe the task, choose a category, and set your budget and deadline. It goes live right away." },
  { icon: Zap, title: "Choose your worker", text: "Interested workers show you their profile, past work and ratings. Accept the one you want." },
  { icon: CheckCircle2, title: "Review the finished work", text: "Approve the submission, request a revision, or raise a dispute if needed." },
];
const workerSteps = [
  { icon: Search, title: "Find a task that fits", text: "Browse open tasks by category, price, and deadline. Choose work that suits your skills." },
  { icon: Briefcase, title: "Lock it. Complete it.", text: "Reserve the task, finish the work, and submit your notes, file, or link before the timer ends." },
  { icon: Coins, title: "Earn through task-based work", text: "Get your work approved and build your reputation with client ratings. No job applications." },
];

const popularCategories = [
  { icon: Palette, name: "Web Design" },
  { icon: Database, name: "Data Entry" },
  { icon: Headphones, name: "Customer Support" },
  { icon: PenLine, name: "Content Writing" },
  { icon: Search, name: "Research" },
  { icon: Languages, name: "Translation" },
  { icon: UserRoundCheck, name: "Virtual Assistance" },
];

// Add a `photo` to a member once their picture is supplied; until then a placeholder is shown.
const team: { name: string; role: string; bio: string; photo?: string }[] = [
  { name: "Kaveendra Joshi", role: "Research Support", bio: "Kaveendra studies how clients and workers actually get work done: the market, the day-to-day workflows and what people ask for most. Those findings shape which features we build next, so every improvement to FrustFreeOps starts from a real need rather than a guess." },
  { name: "Dhruva Naik", role: "Product Tester", bio: "Dhruva tests every part of FrustFreeOps end to end before it reaches you, from posting a task to getting paid out. By hunting down the edge cases and confirming payouts work as promised, he keeps the platform dependable as it grows." },
];

const Index = () => (
  <main className="min-h-screen bg-background text-foreground">
    <SEO title="FrustFreeOps | Post a Task. Get It Done Fast." description="FrustFreeOps is a task marketplace for quick paid work where clients post paid tasks and available workers lock and complete them to earn money, without monthly retainers or a hiring process." path="/" />
    <Header />
    <section id="hero" className="container scroll-mt-16 px-6 pb-16 pt-28 lg:pb-20 lg:pt-32">
      <HomeProPromotion />
      <div className="mx-auto max-w-4xl text-center">
        <img src={logoIcon} alt="" aria-hidden="true" className="mx-auto mb-4 h-12 w-12" />
        <p className="mb-3 text-xl font-semibold">FrustFreeOps</p>
        <p className="mb-5 text-sm font-medium text-muted-foreground">The task marketplace for quick paid work</p>
        <h1 className="text-4xl font-bold leading-tight md:text-5xl lg:text-6xl">Connecting <span className="text-primary">Intent</span> with <span className="text-primary">Impact</span></h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg leading-7 text-muted-foreground md:text-xl">Post a task, get it done fast. Find tasks, lock, and earn.</p>
        <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild size="lg" className="px-8 text-base"><Link to="/auth?mode=signup&role=client">Post a Task <ArrowRight className="h-4 w-4" /></Link></Button>
          <Button asChild size="lg" variant="outline" className="px-8 text-base"><Link to="/auth?mode=signup&role=worker">Find Work <Search className="h-4 w-4" /></Link></Button>
        </div>
      </div>
    </section>
    <section aria-label="Task marketplace benefits" className="border-y border-border bg-muted/40">
      <dl className="container grid gap-8 px-6 py-10 sm:grid-cols-3">
        {[
          { title: "Fast turnaround", text: "Tasks are picked up and completed quickly." },
          { title: "Flexible work", text: "Choose the tasks that fit your skills and time." },
          { title: "No monthly retainers", text: "Post individual tasks, not long-term commitments." },
        ].map(item => <div key={item.title} className="text-center"><dt className="text-lg font-semibold">{item.title}</dt><dd className="mt-2 text-sm text-muted-foreground">{item.text}</dd></div>)}
      </dl>
    </section>
    <section id="how-it-works" className="scroll-mt-16">
      <div className="container px-6 py-20">
        <h2 className="mb-12 text-center text-3xl font-semibold">One marketplace. Two ways to get moving.</h2>
        <div className="grid gap-12 md:grid-cols-2 md:gap-16">
          {[
            { label: "For clients", heading: "Less waiting. More done.", steps: clientSteps, cta: "Post a Task", to: "/auth?mode=signup&role=client" },
            { label: "For workers", heading: "Your skills. Your next task.", steps: workerSteps, cta: "Find Work", to: "/auth?mode=signup&role=worker" },
          ].map(col => <div key={col.label} className="min-w-0">
            <p className="text-sm font-semibold uppercase text-primary">{col.label}</p><h3 className="mt-2 text-2xl font-semibold">{col.heading}</h3>
            <ol className="mt-6 space-y-6">{col.steps.map(step => <li key={step.title} className="flex gap-4"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><step.icon className="h-5 w-5" /></span><div className="min-w-0"><p className="font-semibold">{step.title}</p><p className="mt-1 text-sm leading-6 text-muted-foreground">{step.text}</p></div></li>)}</ol>
            <Button asChild variant="outline" className="mt-8"><Link to={col.to}>{col.cta}<ArrowRight /></Link></Button>
          </div>)}
        </div>
      </div>
    </section>
    <section id="categories" aria-labelledby="categories-heading" className="scroll-mt-16 border-t border-border bg-muted/40">
      <div className="container px-6 py-20">
        <div className="mx-auto max-w-2xl text-center"><h2 id="categories-heading" className="text-3xl font-semibold">Popular Categories</h2><p className="mt-3 text-muted-foreground">Examples of the work clients post and workers complete every day.</p></div>
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{popularCategories.map(c => <li key={c.name} className="flex items-center gap-4 rounded-lg border border-border bg-card p-5 transition-colors hover:border-primary/50"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><c.icon className="h-5 w-5" aria-hidden="true" /></span><span className="font-medium">{c.name}</span></li>)}</ul>
      </div>
    </section>
    <section id="plans" aria-labelledby="plans-heading" className="scroll-mt-16 border-t border-border">
      <div className="container px-6 py-20">
        <div className="mx-auto max-w-2xl text-center"><h2 id="plans-heading" className="text-3xl font-semibold">Plans</h2><p className="mt-3 text-muted-foreground">Free to start for clients and workers. Client Pro is the one paid plan today.</p></div>
        <PlansOutline className="mt-12" />
      </div>
    </section>
    <section id="about" aria-labelledby="about-heading" className="scroll-mt-16 border-t border-border">
      <div className="container px-6 py-20">
        <h2 id="about-heading" className="text-center text-3xl font-semibold">About FrustFreeOps</h2>
        <div className="mx-auto mt-12 grid max-w-5xl gap-6 md:grid-cols-2">
          <div className="rounded-lg border border-border bg-card p-6"><h3 className="text-lg font-semibold">Posting a task</h3><p className="mt-3 leading-7 text-muted-foreground">Post what you need with a short description, your price and a deadline. Your task goes live the moment you submit it, with no waiting for approval. When a worker shows interest, review their profile, past work and ratings, then accept or decline. You pay securely as you accept, and work starts.</p></div>
          <div className="rounded-lg border border-border bg-card p-6"><h3 className="text-lg font-semibold">Finding work</h3><p className="mt-3 leading-7 text-muted-foreground">Browse open tasks that match your skills and show interest. The client reviews your profile, so add a picture, bio and skills. Once they accept you, complete the work before the timer ends, submit it for review, and get paid when it's approved.</p></div>
        </div>
        <div className="mx-auto mt-16 max-w-5xl">
          <h3 id="team-heading" className="text-center text-2xl font-semibold">Meet the Team</h3>
          <p className="mx-auto mt-3 max-w-2xl text-center text-muted-foreground">The people helping FrustFreeOps grow, one improvement at a time.</p>
          <ul aria-labelledby="team-heading" className="mt-8 grid gap-6 md:grid-cols-2">{team.map(m => <li key={m.name} className="flex flex-col gap-5 rounded-lg border border-border bg-card p-6 sm:flex-row">
            {m.photo
              ? <img src={m.photo} alt={m.name} loading="lazy" className="h-24 w-24 shrink-0 rounded-full object-cover" />
              : <div role="img" aria-label={`Photo of ${m.name} coming soon`} className="flex h-24 w-24 shrink-0 flex-col items-center justify-center gap-1 rounded-full border-2 border-dashed border-border bg-muted/50 text-muted-foreground"><UserRound className="h-7 w-7" aria-hidden="true" /><span className="text-[10px] font-medium uppercase tracking-wide">Photo soon</span></div>}
            <div className="min-w-0"><p className="text-lg font-semibold">{m.name}</p><p className="text-sm font-medium text-primary">{m.role}</p><p className="mt-3 text-sm leading-6 text-muted-foreground">{m.bio}</p></div>
          </li>)}</ul>
        </div>
        <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row"><Button asChild size="lg"><Link to="/auth?mode=signup&role=client">Post a Task <ArrowRight className="h-4 w-4" /></Link></Button><Button asChild size="lg" variant="ghost"><Link to="/auth?mode=signup&role=worker">Find Work</Link></Button></div>
      </div>
    </section>
    <Footer />
  </main>
);
export default Index;
