import { motion } from "framer-motion";
import { Cpu, Settings, BarChart3, UserCheck, Users, Zap, RefreshCcw, Gauge, Mail, GitBranch } from "lucide-react";

const pillars = [
  {
    title: "Workflow Automation",
    icon: Cpu,
    items: [
      { icon: BarChart3, label: "CRM Automation" },
      { icon: GitBranch, label: "Lead Routing" },
      { icon: Gauge, label: "Reporting Systems" },
      { icon: Settings, label: "Process Automation" },
    ],
  },
  {
    title: "Managed Operations",
    icon: Users,
    items: [
      { icon: UserCheck, label: "Dedicated Operators" },
      { icon: Zap, label: "Daily Execution" },
      { icon: Settings, label: "Admin Management" },
      { icon: Mail, label: "Client Follow-ups" },
    ],
  },
  {
    title: "Continuous Optimization",
    icon: RefreshCcw,
    items: [
      { icon: RefreshCcw, label: "Monthly Workflow Improvements" },
      { icon: Zap, label: "Efficiency Upgrades" },
      { icon: Gauge, label: "Performance Monitoring" },
    ],
  },
];

export const Services = () => {
  return (
    <section className="py-32 lg:py-40 relative">
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-secondary/20 to-transparent" />
      
      <div className="container px-6 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8 }}
          className="text-center max-w-4xl mx-auto mb-20"
        >
          <span className="text-primary/80 text-xs font-medium tracking-[0.2em] uppercase mb-6 block">
            Our Services
          </span>
          <h2 className="text-4xl md:text-5xl lg:text-6xl font-light tracking-tight mb-8 text-foreground">
            Automation-First Operations With{" "}
            <span className="font-semibold underline-curve">Human Execution Support.</span>
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed max-w-2xl mx-auto">
            Three structured pillars powering your entire operations stack.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
          {pillars.map((pillar, index) => (
            <motion.div
              key={pillar.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, delay: index * 0.15 }}
              className="group p-10 rounded-2xl bg-card/30 border border-border/30 hover:border-primary/30 transition-all duration-500"
            >
              <div className="w-14 h-14 rounded-xl bg-primary/10 flex items-center justify-center mb-6 group-hover:bg-primary/20 transition-all duration-500">
                <pillar.icon className="w-7 h-7 text-primary/70" strokeWidth={1.5} />
              </div>
              <h3 className="text-xl font-light mb-6 text-foreground">{pillar.title}</h3>
              <ul className="space-y-4">
                {pillar.items.map((item) => (
                  <li key={item.label} className="flex items-center gap-3">
                    <item.icon className="w-4 h-4 text-primary/60 flex-shrink-0" strokeWidth={1.5} />
                    <span className="text-sm text-muted-foreground/80 font-light">{item.label}</span>
                  </li>
                ))}
              </ul>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};
