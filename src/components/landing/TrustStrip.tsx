import { motion } from "framer-motion";
import { Shield, Zap, Users, Clock, Sparkles } from "lucide-react";

const stats = [
  { value: "$300K+", label: "MRR clients supported" },
  { value: "48hr", label: "Deployment time" },
  { value: "24/7", label: "Operational coverage" },
  { value: "100%", label: "NDA-protected" },
];

const pills = [
  { icon: Sparkles, label: "AI + Human hybrid" },
  { icon: Users, label: "Dedicated ops pod" },
  { icon: Shield, label: "NDA-protected" },
  { icon: Zap, label: "Custom automations" },
  { icon: Clock, label: "Same-day response" },
];

export const TrustStrip = () => {
  return (
    <section className="relative bg-dark-base text-white border-y border-dark-hairline">
      <div className="container px-6 py-14">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-10"
        >
          <p className="text-xs uppercase tracking-[0.2em] text-white/40 mb-2">
            Trusted operational backbone
          </p>
          <p className="text-white/70 text-sm max-w-2xl mx-auto">
            Quietly running the back office of founders, coaches, agencies, and online
            education businesses scaling past seven figures.
          </p>
        </motion.div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {stats.map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: i * 0.08 }}
              className="rounded-xl bg-white/[0.03] border border-white/10 p-5 text-center"
            >
              <div className="text-2xl md:text-3xl font-semibold text-white">
                {s.value}
              </div>
              <div className="text-xs text-white/50 mt-1">{s.label}</div>
            </motion.div>
          ))}
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          {pills.map((p) => (
            <div
              key={p.label}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/[0.03] border border-white/10 text-sm text-white/70"
            >
              <p.icon className="w-3.5 h-3.5 text-primary" />
              {p.label}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
