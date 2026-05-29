import { motion } from "framer-motion";
import { Briefcase, Workflow, Settings2, Cpu } from "lucide-react";

const services = [
  {
    icon: Briefcase,
    title: "Operations Support",
    outcome: "Take execution off the founder's plate.",
    items: [
      "Executive & founder support",
      "Customer support operations",
      "Client onboarding & coordination",
      "Day-to-day team coordination",
    ],
  },
  {
    icon: Workflow,
    title: "Systems & SOP Development",
    outcome: "Replace tribal knowledge with structure.",
    items: [
      "Process mapping",
      "SOP creation & rollout",
      "Workflow optimization",
      "Internal documentation hubs",
    ],
  },
  {
    icon: Settings2,
    title: "Automation Systems",
    outcome: "Remove repetitive work entirely.",
    items: [
      "CRM automation",
      "Client onboarding automation",
      "Workflow & task automation",
      "Reporting & dashboard automation",
    ],
  },
  {
    icon: Cpu,
    title: "AI Infrastructure",
    outcome: "Scale capacity without adding headcount.",
    items: [
      "AI agents & assistants",
      "AI chatbots & support flows",
      "AI voice & booking systems",
      "AI-powered internal workflows",
    ],
  },
];
export const ServicesGrid = () => {
  return (
    <section id="services" className="relative bg-dark-base text-white py-24 lg:py-32">

      <div className="absolute inset-0 bg-grid-dark opacity-20" />
      <div className="container px-6 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="max-w-2xl mb-16"
        >
          <span className="text-primary text-xs font-semibold tracking-[0.2em] uppercase mb-3 block">
            Four Service Pillars
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight text-white mb-4">
            People, systems & AI — under one roof.
          </h2>
          <p className="text-white/60 text-lg">
            Four integrated pillars of operational infrastructure: human execution,
            documented systems, business automation, and AI.
          </p>
        </motion.div>

        </motion.div>

        <div className="grid md:grid-cols-2 gap-5">
          {services.map((s, i) => (
            <motion.div
              key={s.title}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: i * 0.08 }}
              className="group relative rounded-2xl bg-dark-card border border-dark-hairline p-8 hover:border-primary/40 transition-all duration-500 overflow-hidden"
            >
              <div className="absolute -top-20 -right-20 w-60 h-60 bg-primary/0 group-hover:bg-primary/10 blur-3xl transition-all duration-700" />

              <div className="relative">
                <div className="flex items-center justify-between mb-6">
                  <div className="w-12 h-12 rounded-xl bg-primary/15 border border-primary/20 flex items-center justify-center">
                    <s.icon className="w-5.5 h-5.5 text-primary" strokeWidth={1.75} />
                  </div>
                  <span className="text-[10px] uppercase tracking-[0.2em] text-white/40">
                    0{i + 1}
                  </span>
                </div>

                <h3 className="text-xl font-semibold text-white mb-1.5">{s.title}</h3>
                <p className="text-primary/90 text-sm mb-5">{s.outcome}</p>

                <ul className="space-y-2.5">
                  {s.items.map((item) => (
                    <li
                      key={item}
                      className="flex items-center gap-3 text-sm text-white/70"
                    >
                      <span className="w-1 h-1 rounded-full bg-primary" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};
