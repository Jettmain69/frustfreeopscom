import { motion } from "framer-motion";
import { PhoneCall, Search, Settings2, Rocket } from "lucide-react";

const steps = [
  {
    icon: PhoneCall,
    title: "Book onboarding call",
    description: "30-min strategy call. We map your bottlenecks and the systems you need.",
  },
  {
    icon: Search,
    title: "We analyze workflows",
    description: "Audit your inbox, tools, processes, and execution gaps end-to-end.",
  },
  {
    icon: Settings2,
    title: "We build systems & structure",
    description: "SOPs, dashboards, automations, and a trained operator running them.",
  },
  {
    icon: Rocket,
    title: "Your business runs smoother",
    description: "You focus on growth. We handle the operational backbone every day.",
  },
];

export const HowItWorks = () => {
  return (
    <section
      id="how-it-works"
      className="relative bg-dark-base text-white py-24 lg:py-32 border-t border-dark-hairline"
    >
      <div className="container px-6">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-2xl mx-auto mb-16"
        >
          <span className="text-primary text-xs font-semibold tracking-[0.2em] uppercase mb-3 block">
            How It Works
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight text-white mb-4">
            From chaos to clarity in 4 steps.
          </h2>
        </motion.div>

        <div className="relative max-w-6xl mx-auto">
          <div className="hidden lg:block absolute top-14 left-[12.5%] right-[12.5%] h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent" />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {steps.map((s, i) => (
              <motion.div
                key={s.title}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: i * 0.1 }}
                className="relative rounded-2xl bg-dark-card border border-dark-hairline p-6 hover:border-primary/40 transition-all duration-500"
              >
                <div className="relative w-12 h-12 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center mb-5">
                  <s.icon className="w-5 h-5 text-primary" strokeWidth={1.75} />
                </div>
                <div className="text-[10px] uppercase tracking-[0.2em] text-white/40 mb-1.5">
                  Step {String(i + 1).padStart(2, "0")}
                </div>
                <h3 className="text-base font-semibold text-white mb-2">{s.title}</h3>
                <p className="text-sm text-white/60 leading-relaxed">{s.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
