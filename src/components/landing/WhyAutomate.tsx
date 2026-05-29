import { motion } from "framer-motion";
import { X, Check } from "lucide-react";

const before = [
  "Manual lead tracking",
  "Missed follow-ups",
  "Repetitive customer support",
  "Messy onboarding",
  "Founder managing everything",
];

const after = [
  "Automated workflows",
  "Organized systems",
  "Consistent processes",
  "Faster execution",
  "More time for growth",
];

export const WhyAutomate = () => {
  return (
    <section className="relative bg-dark-base text-white py-24 lg:py-32 border-t border-dark-hairline">
      <div className="absolute inset-0 bg-grid-dark opacity-20" />
      <div className="container px-6 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="max-w-3xl mx-auto text-center mb-16"
        >
          <span className="text-primary text-xs font-semibold tracking-[0.2em] uppercase mb-3 block">
            Hire smarter, not heavier
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight text-white mb-5">
            Why hire more staff when you can automate?
          </h2>
          <p className="text-white/65 text-lg leading-relaxed">
            Most businesses waste dozens of hours every week on repetitive operational
            work. Instead of throwing more people at the problem, we identify bottlenecks
            and build systems that remove the manual work entirely.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-2 gap-5 max-w-5xl mx-auto">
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
              <span className="text-xs text-white/40">Manual operations</span>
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

          <motion.div
            initial={{ opacity: 0, x: 10 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="rounded-2xl bg-dark-card border border-primary/30 p-8 shadow-glow-violet"
          >
            <div className="flex items-center gap-2 mb-6">
              <span className="text-xs uppercase tracking-[0.2em] text-primary">After</span>
              <span className="text-xs text-white/40">Systems & automation</span>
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
