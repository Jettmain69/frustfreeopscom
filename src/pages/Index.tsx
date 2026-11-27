import { Link } from "react-router-dom";
import { ArrowRight, Briefcase, CheckCircle2, ClipboardList, Coins, Search, Star, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SEO } from "@/components/SEO";
import { useAuth } from "@/contexts/auth-context";

const PLATFORM = "TaskDash";

const clientSteps = [
  { icon: ClipboardList, title: "Describe your task", text: "Add a title, details, category, price and deadline." },
  { icon: Zap, title: "A worker locks it in", text: "Qualified workers pick it up and start right away." },
  { icon: CheckCircle2, title: "Approve and rate", text: "Review the delivered work, approve it and leave a rating." },
];

const workerSteps = [
  { icon: Search, title: "Browse open tasks", text: "See tasks by category, price and deadline." },
  { icon: Briefcase, title: "Claim and deliver", text: "Lock a task, do the work and submit your deliverable." },
  { icon: Coins, title: "Get paid, build reputation", text: "Earn for approved work and grow your rating." },
];

const Index = () => {
  const { user } = useAuth();
  return (
    <main className="min-h-screen bg-background text-foreground">
      <SEO
        title={`${PLATFORM} | Post a task, get it done fast`}
        description="A task marketplace: clients post tasks and get them done fast, workers find tasks and earn money."
        path="/"
      />
      <header className="border-b border-border">
        <div className="container flex h-16 items-center justify-between px-6">
          <Link to="/" className="flex items-center gap-2 text-lg font-bold tracking-tight">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground"><Zap className="h-4 w-4" /></span>
            {PLATFORM}
          </Link>
          <nav className="flex items-center gap-2">
            {user ? (
              <Button asChild size="sm"><Link to="/dashboard">Dashboard</Link></Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm"><Link to="/auth">Sign in</Link></Button>
                <Button asChild size="sm"><Link to="/auth?mode=signup">Sign up</Link></Button>
              </>
            )}
          </nav>
        </div>
      </header>

      <section className="container px-6 py-20 lg:py-28">
        <div className="mx-auto max-w-3xl text-center">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground">
            <Star className="h-3.5 w-3.5 text-primary" /> The marketplace for getting small jobs done
          </p>
          <h1 className="text-4xl font-bold tracking-tight md:text-6xl">
            Post a task, get it done fast.<br />
            <span className="text-primary">Find tasks, earn money.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-lg text-muted-foreground">
            Clients post what they need done. Workers pick it up, deliver, and get rated. Simple, fast and fair for both sides.
          </p>
          <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
            <Button asChild size="lg" className="px-8 text-base">
              <Link to="/auth?mode=signup&role=client">Post a Task <ArrowRight className="ml-1 h-4 w-4" /></Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="px-8 text-base">
              <Link to="/auth?mode=signup&role=worker">Find Work <Search className="ml-1 h-4 w-4" /></Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="border-t border-border bg-muted/40">
        <div className="container grid gap-8 px-6 py-20 md:grid-cols-2">
          {[
            { label: "For clients", heading: "Get it done fast", steps: clientSteps, cta: "Post a Task", to: "/auth?mode=signup&role=client" },
            { label: "For workers", heading: "Earn on your schedule", steps: workerSteps, cta: "Find Work", to: "/auth?mode=signup&role=worker" },
          ].map((col) => (
            <div key={col.label} className="rounded-xl border border-border bg-card p-8">
              <p className="text-sm font-semibold uppercase tracking-wider text-primary">{col.label}</p>
              <h2 className="mt-2 text-2xl font-bold">{col.heading}</h2>
              <ol className="mt-6 space-y-5">
                {col.steps.map((s) => (
                  <li key={s.title} className="flex gap-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><s.icon className="h-5 w-5" /></span>
                    <div>
                      <p className="font-semibold">{s.title}</p>
                      <p className="text-sm text-muted-foreground">{s.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <Button asChild className="mt-8"><Link to={col.to}>{col.cta}</Link></Button>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="container flex flex-col items-center justify-between gap-2 px-6 py-8 text-sm text-muted-foreground sm:flex-row">
          <span className="font-semibold text-foreground">{PLATFORM}</span>
          <span>© {new Date().getFullYear()} {PLATFORM}. All rights reserved.</span>
        </div>
      </footer>
    </main>
  );
};

export default Index;
