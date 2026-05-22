import { motion } from "framer-motion";
import {
  ArrowRight,
  Bot,
  Cog,
  Globe,
  Workflow,
  FileText,
  Phone,
  CheckCircle2,
  Zap,
  LineChart,
  Network,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Header } from "@/components/landing/Header";
import { Footer } from "@/components/landing/Footer";
import { Button } from "@/components/ui/button";
import { SEO } from "@/components/SEO";
import { trackBookingClick } from "@/lib/analytics";

const systemsFeatures = [
  {
    icon: Workflow,
    title: "Workflow Automation",
    outcome: "Cut 20+ hours of manual work per week.",
    desc: "Connect your stack — CRM, email, billing, project tools — into one automated operating system.",
  },
  {
    icon: Cog,
    title: "CRM Infrastructure",
    outcome: "Stop losing deals to chaos.",
    desc: "A CRM built around your sales motion, with pipelines, automated follow-ups, and clean reporting.",
  },
  {
    icon: FileText,
    title: "SOPs & Documentation",
    outcome: "Make your business run without you.",
    desc: "Documented systems so any new hire ramps in days, not months, and execution doesn't depend on memory.",
  },
];

const aiFeatures = [
  {
    icon: Phone,
    title: "AI Call Handling",
    outcome: "Never miss revenue again.",
    desc: "AI voice agents that answer, qualify, and book appointments 24/7 — at a fraction of the cost of a team.",
  },
  {
    icon: Bot,
    title: "Automated Follow-ups",
    outcome: "Close the leads you're already paying for.",
    desc: "AI-driven email, SMS, and voice follow-ups that turn cold pipeline into booked calls.",
  },
  {
    icon: Globe,
    title: "Multilingual AI Agents",
    outcome: "Serve every customer, in every language.",
    desc: "Natural-sounding voice agents that expand your reach without expanding your headcount.",
  },
];

const outcomes = [
  { icon: Zap, stat: "20+ hrs", label: "Founder time recovered weekly" },
  { icon: LineChart, stat: "3–5x", label: "Output without new hires" },
  { icon: Network, stat: "24/7", label: "Always-on operational coverage" },
];

const Scaling = () => {
  return (
    <main className="min-h-screen bg-dark-base text-white">
      <SEO
        title="Scale Without Hiring | Systems & AI Infrastructure | FrustFreeOps"
        description="Operational systems, workflow automation, and AI agents that let online businesses scale past 7-figures without adding headcount."
        path="/scaling"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "Service",
          name: "Systems & AI Infrastructure",
          provider: { "@type": "Organization", name: "FrustFreeOps" },
          description:
            "Workflow automation, CRM infrastructure, SOPs, and AI voice agents for online businesses scaling past 7-figures.",
          areaServed: "Worldwide",
        }}
      />
      <Header />

      {/* Hero */}
      <section className="relative pt-36 pb-24 overflow-hidden">
        <div className="absolute inset-0 bg-grid-dark opacity-20" />
        <div className="absolute inset-0 bg-radial-violet" />
        <div className="container px-6 relative z-10">
          <div className="max-w-3xl mx-auto text-center">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-semibold tracking-[0.15em] uppercase mb-8"
            >
              Systems + AI Infrastructure
            </motion.div>
            <motion.h1
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="text-4xl md:text-5xl lg:text-6xl font-semibold leading-[1.05] tracking-tight mb-6 text-white"
            >
              Scale past 7-figures{" "}
              <span className="text-gradient-purple">without adding headcount.</span>
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="text-lg md:text-xl text-white/65 max-w-2xl mx-auto mb-10"
            >
              We engineer the systems and deploy the AI agents that take execution off your
              plate — so your business runs on infrastructure, not heroics.
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.3 }}
              className="flex flex-col sm:flex-row items-center justify-center gap-3"
            >
              <Button
                asChild
                size="lg"
                className="text-base px-7 shadow-glow-violet"
              >
                <Link
                  to="/book-call"
                  onClick={() => trackBookingClick("scaling_hero", "Book Strategy Call")}
                >
                  Book Strategy Call <ArrowRight className="w-4 h-4 ml-1" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="text-base px-7 bg-white/5 border-white/15 text-white hover:bg-white/10 hover:text-white"
              >
                <a href="#systems">See What We Build</a>
              </Button>
            </motion.div>

            {/* Outcome strip */}
            <div className="mt-16 grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-3xl mx-auto">
              {outcomes.map((o, i) => (
                <motion.div
                  key={o.label}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.4 + i * 0.08 }}
                  className="rounded-xl bg-dark-card border border-dark-hairline px-5 py-4 flex items-center gap-3 text-left"
                >
                  <div className="w-9 h-9 rounded-lg bg-primary/15 border border-primary/20 flex items-center justify-center shrink-0">
                    <o.icon className="w-4 h-4 text-primary" strokeWidth={1.75} />
                  </div>
                  <div>
                    <div className="text-white font-semibold text-sm">{o.stat}</div>
                    <div className="text-white/55 text-xs">{o.label}</div>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Systems Build */}
      <section id="systems" className="relative py-24 lg:py-32 border-t border-dark-hairline">
        <div className="container px-6">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="max-w-2xl mb-16"
          >
            <span className="text-primary text-xs font-semibold tracking-[0.2em] uppercase mb-3 block">
              Systems Build
            </span>
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight text-white mb-4">
              Operational infrastructure, built around your business.
            </h2>
            <p className="text-white/60 text-lg">
              We design and ship the workflows, automations, and documentation that turn a
              chaotic operation into a predictable machine.
            </p>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-5">
            {systemsFeatures.map((f, i) => (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: i * 0.08 }}
                className="group relative rounded-2xl bg-dark-card border border-dark-hairline p-8 hover:border-primary/40 transition-all duration-500 overflow-hidden"
              >
                <div className="absolute -top-20 -right-20 w-60 h-60 bg-primary/0 group-hover:bg-primary/10 blur-3xl transition-all duration-700" />
                <div className="relative">
                  <div className="w-12 h-12 rounded-xl bg-primary/15 border border-primary/20 flex items-center justify-center mb-6">
                    <f.icon className="w-5 h-5 text-primary" strokeWidth={1.75} />
                  </div>
                  <h3 className="text-lg font-semibold text-white mb-1.5">{f.title}</h3>
                  <p className="text-primary/90 text-sm mb-3">{f.outcome}</p>
                  <p className="text-sm text-white/60 leading-relaxed">{f.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* AI Voice Agent */}
      <section className="relative py-24 lg:py-32 border-t border-dark-hairline">
        <div className="absolute inset-0 bg-radial-violet opacity-60" />
        <div className="container px-6 relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="max-w-2xl mb-16"
          >
            <span className="text-primary text-xs font-semibold tracking-[0.2em] uppercase mb-3 block">
              AI Layer
            </span>
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight text-white mb-4">
              AI agents that work while you sleep.
            </h2>
            <p className="text-white/60 text-lg">
              Voice and workflow agents that handle calls, qualify leads, and follow up
              automatically — so revenue never slips through the cracks.
            </p>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-5">
            {aiFeatures.map((f, i) => (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: i * 0.08 }}
                className="group relative rounded-2xl bg-dark-card border border-dark-hairline p-8 hover:border-primary/40 transition-all duration-500 overflow-hidden"
              >
                <div className="absolute -top-20 -right-20 w-60 h-60 bg-primary/0 group-hover:bg-primary/10 blur-3xl transition-all duration-700" />
                <div className="relative">
                  <div className="w-12 h-12 rounded-xl bg-primary/15 border border-primary/20 flex items-center justify-center mb-6">
                    <f.icon className="w-5 h-5 text-primary" strokeWidth={1.75} />
                  </div>
                  <h3 className="text-lg font-semibold text-white mb-1.5">{f.title}</h3>
                  <p className="text-primary/90 text-sm mb-3">{f.outcome}</p>
                  <p className="text-sm text-white/60 leading-relaxed">{f.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Why this matters */}
      <section className="relative py-24 lg:py-32 border-t border-dark-hairline">
        <div className="container px-6">
          <div className="grid lg:grid-cols-2 gap-10 items-start max-w-6xl mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              <span className="text-primary text-xs font-semibold tracking-[0.2em] uppercase mb-3 block">
                Why This Matters
              </span>
              <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-white mb-4">
                Hiring more people doesn't fix a broken operation.
              </h2>
              <p className="text-white/65 text-lg leading-relaxed">
                Most founders try to scale by adding headcount — and end up with more chaos,
                more payroll, and the same bottlenecks. We replace that with infrastructure:
                documented systems, automated workflows, and AI agents that do the repetitive
                work, so your team can finally focus on growth.
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="rounded-2xl bg-dark-card border border-dark-hairline p-8"
            >
              <ul className="space-y-4">
                {[
                  "Replace manual work with documented, automated workflows",
                  "Deploy AI agents that handle calls, follow-ups, and routing 24/7",
                  "Build a CRM and ops stack your team actually uses",
                  "Make your business run independently of any one person",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-3 text-white/80">
                    <CheckCircle2
                      className="w-5 h-5 text-primary mt-0.5 shrink-0"
                      strokeWidth={1.75}
                    />
                    <span className="text-sm leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="relative py-24 lg:py-32 border-t border-dark-hairline overflow-hidden">
        <div className="absolute inset-0 bg-radial-violet" />
        <div className="container px-6 relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="max-w-3xl mx-auto text-center"
          >
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight text-white mb-5">
              Ready to scale on systems instead of stress?
            </h2>
            <p className="text-white/65 text-lg mb-9">
              Book a strategy call. We'll map your operational gaps and show you exactly
              what to systemize, automate, or hand off to AI.
            </p>
            <Button asChild size="lg" className="text-base px-8 shadow-glow-violet">
              <Link
                to="/book-call"
                onClick={() => trackBookingClick("scaling_final", "Book Strategy Call")}
              >
                Book Strategy Call <ArrowRight className="w-4 h-4 ml-1" />
              </Link>
            </Button>
          </motion.div>
        </div>
      </section>

      <Footer />
    </main>
  );
};

export default Scaling;
