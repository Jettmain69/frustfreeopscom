import { motion } from "framer-motion";
import { Briefcase, Settings2, Headphones, Cpu, ArrowRight } from "lucide-react";

const services = [
  {
    icon: Briefcase,
    title: "Executive Support",
    outcome: "Get your time back.",
    items: [
      "Inbox & calendar management",
      "Founder assistance",
      "Follow-ups & coordination",
      "Travel & logistics",
    ],
  },
  {
    icon: Settings2,
    title: "Operations Management",
    outcome: "Run on systems, not chaos.",
    items: [
      "SOP design & rollout",
      "Team coordination",
      "Live operational dashboards",
      "Workflow management",
    ],
  },
  {
    icon: Headphones,
    title: "Customer Support Systems",
    outcome: "Never drop a customer again.",
    items: [
      "Ticket handling",
      "Client onboarding",
      "Refunds & disputes",
      "CRM organization",
    ],
  },
  {
    icon: Cpu,
    title: "Automation & AI Systems",
    outcome: "Scale without adding headcount.",
    items: [
      "Workflow automation",
      "AI agents & assistants",
      "Lead tracking & routing",
      "Onboarding automation",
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
            What We Run For You
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight text-white mb-4">
            Operational outcomes, not task lists.
          </h2>
          <p className="text-white/60 text-lg">
            Four integrated layers of operational infrastructure that take execution off
            the founder's plate.
          </p>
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
