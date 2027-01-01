import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Header } from "@/components/landing/Header";
import { Footer } from "@/components/landing/Footer";
import { SEO } from "@/components/SEO";
import { TeamSection } from "@/components/landing/TeamSection";
import founderPhoto from "@/assets/sukesh-founder-portrait.jpg.asset.json";

const About = () => (
  <main className="public-theme min-h-screen bg-background text-foreground">
    <SEO title="About FrustFreeOps | Quick Tasks, Flexible Work" description="FrustFreeOps connects people who need tasks done quickly with available professionals who lock and complete paid tasks to earn money." path="/about" />
    <Header />
    <section className="container px-6 pb-14 pt-28">
      <p className="text-sm font-semibold uppercase text-primary">About FrustFreeOps</p>
      <h1 className="mt-4 max-w-3xl text-4xl leading-tight md:text-5xl">Quick tasks. Flexible work. Real opportunity.</h1>
      <p className="mt-6 max-w-3xl text-lg leading-8 text-muted-foreground">FrustFreeOps is a task marketplace for people who need something done and people ready to do it. Clients post paid tasks. Available professionals lock a task, complete the work, and submit it for review.</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row"><Button asChild size="lg"><Link to="/auth?mode=signup&role=client">Post a Task<ArrowRight /></Link></Button><Button asChild size="lg" variant="outline"><Link to="/auth?mode=signup&role=worker">Find Work<ArrowRight /></Link></Button></div>
    </section>
    <section className="container grid gap-6 px-6 pb-14 md:grid-cols-2">
      <div className="rounded-lg border border-border bg-card p-6"><h2 className="text-xl">Posting a task</h2><p className="mt-3 leading-7 text-muted-foreground">Post what you need with a short description, your price and a deadline. Pay securely and your task goes live straight away. When a professional shows interest, review their profile and accept or decline before any work starts.</p></div>
      <div className="rounded-lg border border-border bg-card p-6"><h2 className="text-xl">Finding work</h2><p className="mt-3 leading-7 text-muted-foreground">Browse open tasks that match your skills and show interest. Once a client assigns you, complete the work before the timer ends, submit it for review, and get paid when it's approved.</p></div>
    </section>
    <section className="border-y border-border bg-muted/40"><div className="container grid gap-10 px-6 py-14 md:grid-cols-2">
      <div><h2 className="text-2xl">Our mission</h2><p className="mt-4 leading-7 text-muted-foreground">Make it easier to get individual tasks done quickly and give professionals a flexible way to earn through the work they choose.</p></div>
      <div><h2 className="text-2xl">Work without the wait</h2><ul className="mt-4 space-y-4 text-muted-foreground">{["Clear prices and task details.", "No monthly retainers or hiring process.", "Professional lock windows keep tasks moving.", "Client reviews, revisions, and ratings."].map(text => <li key={text} className="flex gap-3"><CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-primary" />{text}</li>)}</ul></div>
    </div></section>
    <section className="container grid items-center gap-10 px-6 py-16 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <img src={founderPhoto.url} alt="Sukesh Talawar, founder of FrustFreeOps" loading="lazy" className="aspect-square w-full max-w-xs rounded-lg object-cover" />
      <div><p className="text-sm font-semibold uppercase text-primary">Meet the founder</p><h2 className="mt-3 text-3xl">Sukesh Talawar</h2><p className="mt-2 text-sm text-muted-foreground">Founder, FrustFreeOps</p><p className="mt-6 max-w-2xl text-lg leading-8 text-muted-foreground">FrustFreeOps brings clients and professionals together around a simple idea: a task that needs doing can become an opportunity for someone ready to work.</p></div>
    </section>
    <TeamSection />
    <Footer />
  </main>
);
export default About;
