import { motion } from "framer-motion";
import { ArrowRight, CheckCircle2, Zap, Activity, Inbox, Workflow } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { trackBookingClick } from "@/lib/analytics";

export const Hero = () => {
  return (
    <section
      id="hero"
      className="relative overflow-hidden bg-dark-base text-white pt-32 pb-24 lg:pt-40 lg:pb-32"
    >
      <div className="absolute inset-0 bg-grid-dark opacity-40" />
      <div className="absolute inset-0 bg-radial-violet" />
      <div className="absolute -top-32 -left-32 w-96 h-96 bg-primary/20 rounded-full blur-3xl" />
      <div className="absolute bottom-0 right-0 w-[40rem] h-[40rem] bg-primary/10 rounded-full blur-3xl" />

      <div className="container px-6 relative z-10">
        <div className="grid lg:grid-cols-12 gap-12 items-center">
          {/* Copy */}
          <div className="lg:col-span-6">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-medium text-white/80 mb-6 backdrop-blur"

            >
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              Operations, Automation & AI Infrastructure for Online Businesses
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.08 }}
              className="text-4xl md:text-5xl lg:text-6xl font-semibold leading-[1.05] tracking-tight mb-6 text-white"
            >
              Stop drowning in{" "}
              <span className="text-gradient-purple">operations.</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.16 }}
              className="text-lg md:text-xl text-white/70 max-w-xl mb-10 leading-relaxed"
            >
              We help founders and growing businesses build the systems, automations, and
              operational support that eliminate bottlenecks, streamline workflows, and
              free up time for growth.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.24 }}

              className="flex flex-col sm:flex-row items-start sm:items-center gap-4 mb-10"
            >
              <Button asChild size="lg" className="text-base px-7 shadow-glow-violet">
                <Link
                  to="/book-call"
                  onClick={() => trackBookingClick("hero", "Book Strategy Call")}
                >
                  Book Strategy Call <ArrowRight className="w-4 h-4 ml-1" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="text-base px-7 bg-white/5 border-white/15 text-white hover:bg-white/10 hover:text-white"
              >
                <a href="#how-it-works">See How We Work</a>
              </Button>
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.32 }}
              className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-white/60"
            >
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-primary" /> 48-hour deployment
              </span>
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-primary" /> NDA-protected
              </span>
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-primary" /> Dedicated ops pod
              </span>
            </motion.div>
          </div>

          {/* Dashboard mockup */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.2 }}
            className="lg:col-span-6"
          >
            <DashboardMockup />
          </motion.div>
        </div>
      </div>
    </section>
  );
};

const DashboardMockup = () => {
  return (
    <div className="relative">
      <div className="absolute -inset-4 bg-primary/20 blur-3xl rounded-3xl" />
      <div className="relative rounded-2xl bg-dark-card border border-dark-hairline shadow-glow-violet overflow-hidden">
        {/* top bar */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-dark-hairline bg-white/[0.02]">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-red-400/70" />
            <span className="w-2.5 h-2.5 rounded-full bg-yellow-400/70" />
            <span className="w-2.5 h-2.5 rounded-full bg-green-400/70" />
          </div>
          <div className="text-xs text-white/50 font-mono">ops.frustfreeops.io</div>
          <div className="text-xs text-white/40">Live</div>
        </div>

        {/* stat row */}
        <div className="grid grid-cols-3 gap-3 p-5">
          {[
            { label: "Inbox cleared", value: "100%", icon: Inbox },
            { label: "SOPs live", value: "42", icon: Workflow },
            { label: "Automations", value: "18", icon: Zap },
          ].map((s) => (
            <div
              key={s.label}
              className="rounded-xl bg-white/[0.03] border border-white/5 p-3"
            >
              <div className="flex items-center justify-between mb-1.5">
                <s.icon className="w-4 h-4 text-primary" />
                <span className="text-[10px] text-emerald-400">+12%</span>
              </div>
              <div className="text-xl font-semibold text-white">{s.value}</div>
              <div className="text-[11px] text-white/50">{s.label}</div>
            </div>
          ))}
        </div>

        {/* chart placeholder */}
        <div className="px-5 pb-4">
          <div className="rounded-xl bg-white/[0.02] border border-white/5 p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="text-xs text-white/60 flex items-center gap-2">
                <Activity className="w-3.5 h-3.5 text-primary" />
                Operations throughput · 30d
              </div>
              <div className="text-[11px] text-white/40">+38%</div>
            </div>
            <svg viewBox="0 0 300 70" className="w-full h-16">
              <defs>
                <linearGradient id="g1" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="hsl(252 85% 60%)" stopOpacity="0.5" />
                  <stop offset="100%" stopColor="hsl(252 85% 60%)" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d="M0,55 L20,50 L40,52 L60,40 L80,42 L100,30 L120,35 L140,25 L160,28 L180,18 L200,22 L220,14 L240,18 L260,10 L280,12 L300,6 L300,70 L0,70 Z"
                fill="url(#g1)"
              />
              <path
                d="M0,55 L20,50 L40,52 L60,40 L80,42 L100,30 L120,35 L140,25 L160,28 L180,18 L200,22 L220,14 L240,18 L260,10 L280,12 L300,6"
                stroke="hsl(252 85% 70%)"
                strokeWidth="1.5"
                fill="none"
              />
            </svg>
          </div>
        </div>

        {/* task list */}
        <div className="px-5 pb-5">
          <div className="rounded-xl bg-white/[0.02] border border-white/5 divide-y divide-white/5">
            {[
              { label: "Send weekly investor update", state: "done" },
              { label: "Process refund queue", state: "doing" },
              { label: "Onboard new client · ACME", state: "queued" },
            ].map((t) => (
              <div
                key={t.label}
                className="flex items-center justify-between px-4 py-2.5 text-sm"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      t.state === "done"
                        ? "bg-emerald-400"
                        : t.state === "doing"
                        ? "bg-primary animate-pulse"
                        : "bg-white/30"
                    }`}
                  />
                  <span className="text-white/80">{t.label}</span>
                </div>
                <span className="text-[10px] uppercase tracking-wider text-white/40">
                  {t.state}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
