import { motion } from "framer-motion";
import { Search, Cpu, UserCheck, RefreshCcw } from "lucide-react";

const steps = [
  {
    icon: Search,
    title: "Workflow Analysis",
    description: "We audit your entire operation — identifying inefficiencies, bottlenecks, and automation opportunities.",
  },
  {
    icon: Cpu,
    title: "AI Automation Design",
    description: "Custom AI systems built for your workflows. We automate the repetitive so your team can focus on high-value work.",
  },
  {
    icon: UserCheck,
    title: "Human Execution Support",
    description: "Trained operators handle tasks requiring human judgment — client comms, coordination, and quality control.",
  },
  {
    icon: RefreshCcw,
    title: "Ongoing Optimization",
    description: "We continuously refine your systems. As your business evolves, your operations evolve with it.",
  },
];

export const Solutions = () => {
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
            The Solution
          </span>
          <h2 className="text-4xl md:text-5xl lg:text-6xl font-light tracking-tight mb-8 text-foreground">
            Automation-First Operations With{" "}
            <span className="font-semibold underline-curve">Human Execution Support.</span>
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed max-w-2xl mx-auto">
            A fully managed operations engine — powered by custom AI and backed by trained professionals.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-2 gap-6 max-w-5xl mx-auto">
          {steps.map((step, index) => (
            <motion.div
              key={step.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, delay: index * 0.1 }}
              className="group p-10 rounded-2xl bg-card/30 border border-border/30 hover:border-primary/30 transition-all duration-500"
            >
              <div className="w-14 h-14 rounded-xl bg-primary/10 flex items-center justify-center mb-6 group-hover:bg-primary/20 transition-all duration-500">
                <step.icon className="w-7 h-7 text-primary/70" strokeWidth={1.5} />
              </div>
              <h3 className="text-xl font-light mb-3 text-foreground">{step.title}</h3>
              <p className="text-muted-foreground/80 leading-relaxed">
                {step.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};
