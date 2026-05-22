import { motion } from "framer-motion";
import { X, Check, ArrowRight } from "lucide-react";

const before = [
  "Founder buried in operations",
  "Missed follow-ups & dropped balls",
  "No SOPs, everything in your head",
  "Repetitive manual tasks every day",
  "Customer support eating your time",
  "Backend bottlenecks blocking growth",
];

const after = [
  "Founder focused on growth, not inbox",
  "Every lead, client, and task tracked",
  "Documented systems running themselves",
  "Automations handle the repetitive work",
  "Support handled with same-day response",
  "Operations scale without you in the loop",
];

export const Transformation = () => {
  return (
    <section className="relative bg-dark-base text-white py-24 lg:py-32 border-t border-dark-hairline">
      <div className="container px-6 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-2xl mx-auto mb-16"
        >
          <span className="text-primary text-xs font-semibold tracking-[0.2em] uppercase mb-3 block">
            The Transformation
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight text-white mb-4">
            From operational chaos to operational clarity.
          </h2>
          <p className="text-white/60 text-lg">
            What changes when FrustFreeOps becomes your operational backbone.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-2 gap-5 relative max-w-5xl mx-auto">
          {/* Before */}
          <motion.div
            initial={{ opacity: 0, x: -10 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="rounded-2xl bg-dark-card border border-white/10 p-8"
          >
            <div className="flex items-center gap-2 mb-6">
              <span className="text-xs uppercase tracking-[0.2em] text-red-400/80">
                Before
              </span>
              <span className="text-xs text-white/40">Without FrustFreeOps</span>
            </div>
            <ul className="space-y-4">
              {before.map((b) => (
                <li key={b} className="flex items-start gap-3 text-sm text-white/70">
                  <span className="w-5 h-5 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <X className="w-3 h-3 text-red-400" />
                  </span>
                  {b}
                </li>
              ))}
            </ul>
          </motion.div>

          {/* Arrow */}
          <div className="hidden md:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-12 h-12 rounded-full bg-primary shadow-glow-violet items-center justify-center">
            <ArrowRight className="w-5 h-5 text-white" />
          </div>

          {/* After */}
          <motion.div
            initial={{ opacity: 0, x: 10 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="rounded-2xl bg-dark-card border border-primary/30 p-8 shadow-glow-violet"
          >
            <div className="flex items-center gap-2 mb-6">
              <span className="text-xs uppercase tracking-[0.2em] text-primary">After</span>
              <span className="text-xs text-white/40">With FrustFreeOps</span>
            </div>
            <ul className="space-y-4">
              {after.map((a) => (
                <li key={a} className="flex items-start gap-3 text-sm text-white/85">
                  <span className="w-5 h-5 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Check className="w-3 h-3 text-primary" />
                  </span>
                  {a}
                </li>
              ))}
            </ul>
          </motion.div>
        </div>
      </div>
    </section>
  );
};
