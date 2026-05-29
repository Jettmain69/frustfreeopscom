import { motion } from "framer-motion";
import { Target, UserPlus, Headphones, Network, PhoneCall } from "lucide-react";

const systems = [
  {
    icon: Target,
    title: "Lead Management Automation",
    items: [
      "Lead capture",
      "CRM automation",
      "Automated follow-ups",
      "Lead qualification",
    ],
  },
  {
    icon: UserPlus,
    title: "Client Onboarding Systems",
    items: [
      "Welcome workflows",
      "Form collection",
      "Contract automation",
      "Client setup automation",
    ],
  },
  {
    icon: Headphones,
    title: "Customer Support Automation",
    items: [
      "AI support assistants",
      "FAQ systems",
      "Ticket routing",
      "Automated responses",
    ],
  },
  {
    icon: Network,
    title: "Internal Operations Automation",
    items: [
      "Team notifications",
      "Task assignment systems",
      "Reporting dashboards",
      "Workflow automation",
    ],
  },
  {
    icon: PhoneCall,
    title: "AI Voice & AI Agents",
    items: [
      "AI voice agents",
      "AI customer support",
      "AI lead qualification",
      "AI appointment booking",
    ],
  },
];

export const AIAutomationSystems = () => {
  return (
    <section
      id="automation"
      className="relative bg-dark-base text-white py-24 lg:py-32 border-t border-dark-hairline"
    >
      <div className="absolute inset-0 bg-radial-violet opacity-40" />
      <div className="container px-6 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="max-w-2xl mb-16"
        >
          <span className="text-primary text-xs font-semibold tracking-[0.2em] uppercase mb-3 block">
            AI & Automation Systems
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight text-white mb-4">
            Custom automation that scales with you.
          </h2>
          <p className="text-white/60 text-lg">
            We design and implement automation workflows that eliminate repetitive tasks
            and help your business scale efficiently — without bloating headcount.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {systems.map((s, i) => (
            <motion.div
              key={s.title}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: i * 0.08 }}
              className="group relative rounded-2xl bg-dark-card border border-dark-hairline p-7 hover:border-primary/40 transition-all duration-500 overflow-hidden"
            >
              <div className="absolute -top-20 -right-20 w-60 h-60 bg-primary/0 group-hover:bg-primary/10 blur-3xl transition-all duration-700" />
              <div className="relative">
                <div className="w-12 h-12 rounded-xl bg-primary/15 border border-primary/20 flex items-center justify-center mb-5">
                  <s.icon className="w-5 h-5 text-primary" strokeWidth={1.75} />
                </div>
                <h3 className="text-lg font-semibold text-white mb-4">{s.title}</h3>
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
