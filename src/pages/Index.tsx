import { Link } from "react-router-dom";
import { ArrowRight, Briefcase, CheckCircle2, ClipboardList, Coins, Search, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SEO } from "@/components/SEO";
import { Header } from "@/components/landing/Header";
import { Footer } from "@/components/landing/Footer";
import { TASK_CATEGORIES } from "@/lib/tasks";
import logoIcon from "@/assets/logo-icon.svg";

const clientSteps = [
  { icon: ClipboardList, title: "Post what you need", text: "Describe the task, choose a category, and set a fixed price and deadline." },
  { icon: Zap, title: "An available worker locks it", text: "A worker picks up your task and completes it within their lock window." },
  { icon: CheckCircle2, title: "Review the finished work", text: "Approve the submission, request a revision, or raise a dispute if needed." },
];
const workerSteps = [
  { icon: Search, title: "Find a task that fits", text: "Browse open tasks by category, price, and deadline. Choose work that suits your skills." },
  { icon: Briefcase, title: "Lock it. Complete it.", text: "Reserve the task, finish the work, and submit your notes, file, or link before the timer ends." },
  { icon: Coins, title: "Earn through task-based work", text: "Get your work approved and build your reputation with client ratings. No job applications." },
];

const Index = () => (
  <main className="min-h-screen bg-background text-foreground">
    <SEO title="FrustFreeOps | Post a Task. Get It Done Fast." description="FrustFreeOps is a task marketplace for quick paid work where clients post fixed-price tasks and available workers lock and complete them to earn money, without monthly retainers or a hiring process." path="/" />
    <Header />
    <section id="hero" className="container scroll-mt-16 px-6 pb-16 pt-28 lg:pb-20 lg:pt-32">
      <div className="mx-auto max-w-4xl text-center">
        <img src={logoIcon} alt="" aria-hidden="true" className="mx-auto mb-4 h-12 w-12" />
        <p className="mb-3 text-xl font-semibold">FrustFreeOps</p>
        <p className="mb-5 text-sm font-medium text-muted-foreground">The task marketplace for quick paid work</p>
        <h1 className="text-4xl font-bold leading-tight md:text-5xl lg:text-6xl">Post a task. Get it done fast.<br /><span className="text-primary">Find tasks. Lock. Earn.</span></h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg leading-7 text-muted-foreground">Need something done? Post a fixed-price task. Ready to work? Lock an available task and complete it to earn money. No monthly retainers. No hiring process.</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild size="lg" className="px-8 text-base"><Link to="/auth?mode=signup&role=client">Post a Task <ArrowRight className="h-4 w-4" /></Link></Button>
          <Button asChild size="lg" variant="outline" className="px-8 text-base"><Link to="/auth?mode=signup&role=worker">Find Work <Search className="h-4 w-4" /></Link></Button>
        </div>
      </div>
    </section>
    <section aria-label="Task marketplace benefits" className="border-y border-border bg-muted/40">
      <dl className="container grid gap-6 px-6 py-8 sm:grid-cols-3">
        {[
          { title: "Fixed-price tasks", text: "Know the task budget before you start." },
          { title: "Flexible work", text: "Choose the tasks that fit your skills and time." },
          { title: "No monthly retainers", text: "Post individual tasks, not long-term commitments." },
        ].map(item => <div key={item.title} className="text-center"><dt className="text-lg font-semibold">{item.title}</dt><dd className="mt-2 text-sm text-muted-foreground">{item.text}</dd></div>)}
      </dl>
    </section>
    <section id="how-it-works" className="scroll-mt-16">
      <div className="container px-6 py-16">
        <h2 className="mb-10 text-center text-3xl font-semibold">One marketplace. Two ways to get moving.</h2>
        <div className="grid gap-12 md:grid-cols-2 md:gap-16">
          {[
            { label: "For clients", heading: "Less waiting. More done.", steps: clientSteps, cta: "Post a Task", to: "/auth?mode=signup&role=client" },
            { label: "For workers", heading: "Your skills. Your next task.", steps: workerSteps, cta: "Find Work", to: "/auth?mode=signup&role=worker" },
          ].map(col => <div key={col.label} className="min-w-0">
            <p className="text-sm font-semibold uppercase text-primary">{col.label}</p><h3 className="mt-2 text-2xl font-semibold">{col.heading}</h3>
            <ol className="mt-6 space-y-6">{col.steps.map(step => <li key={step.title} className="flex gap-4"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><step.icon className="h-5 w-5" /></span><div className="min-w-0"><p className="font-semibold">{step.title}</p><p className="mt-1 text-sm leading-6 text-muted-foreground">{step.text}</p></div></li>)}</ol>
            <Button asChild className="mt-8"><Link to={col.to}>{col.cta}<ArrowRight /></Link></Button>
          </div>)}
        </div>
      </div>
    </section>
    <section className="border-t border-border bg-muted/40"><div className="container px-6 py-14"><h2 className="text-2xl font-semibold">Everyday tasks. Real opportunities.</h2><p className="mt-3 max-w-2xl text-muted-foreground">From organizing a spreadsheet to creating a design, post the work you need or find the work you can do.</p><ul className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{TASK_CATEGORIES.map(category => <li key={category} className="flex items-center gap-3 border-b border-border py-4 font-medium"><CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />{category}</li>)}</ul></div></section>
    <Footer />
  </main>
);
export default Index;
