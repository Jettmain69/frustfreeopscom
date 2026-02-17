import { motion } from "framer-motion";
import { MessageSquare, Map, Cpu, UserCheck, RefreshCcw } from "lucide-react";

const steps = [
  {
    icon: MessageSquare,
    step: "01",
    title: "Discovery & Audit",
    description: "Deep-dive into your operations, identifying bottlenecks, inefficiencies, and automation opportunities.",
    duration: "30 minutes",
  },
  {
    icon: Map,
    step: "02",
    title: "Workflow Mapping",
    description: "We document every process and create a detailed blueprint of your ideal operations system.",
    duration: "48 hours",
  },
  {
    icon: Cpu,
    step: "03",
    title: "AI System Design",
    description: "Custom AI automations built specifically for your workflows — no cookie-cutter templates.",
    duration: "1-2 weeks",
  },
  {
    icon: UserCheck,
    step: "04",
    title: "Operator Assignment",
    description: "Elite operators trained on your systems take over execution of tasks requiring human judgment.",
    duration: "3-5 days",
  },
  {
    icon: RefreshCcw,
    step: "05",
    title: "Continuous Optimization",
    description: "Ongoing refinement of systems and processes as your business scales and evolves.",
    duration: "Ongoing",
  },
];

export const Timeline = () => {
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
            How It Works
          </span>
          <h2 className="text-4xl md:text-5xl lg:text-6xl font-light tracking-tight text-foreground">
            From Audit to{" "}
            <span className="font-semibold underline-curve">Autopilot.</span>
          </h2>
        </motion.div>

        <div className="max-w-4xl mx-auto">
          <div className="relative">
            <div className="absolute left-8 top-0 bottom-0 w-px bg-border/30 hidden md:block" />

            <div className="space-y-10">
              {steps.map((step, index) => (
                <motion.div
                  key={step.step}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.8, delay: index * 0.15 }}
                  className="relative flex items-start gap-8"
                >
                  <div className="relative z-10 w-16 h-16 rounded-full bg-card/50 border border-primary/30 flex items-center justify-center flex-shrink-0">
                    <step.icon className="w-7 h-7 text-primary/70" strokeWidth={1.5} />
                  </div>

                  <div className="flex-1 pb-8">
                    <div className="flex items-center gap-4 mb-3">
                      <span className="text-primary/70 text-sm font-light">Step {step.step}</span>
                      <span className="text-xs text-muted-foreground/60 px-3 py-1 rounded-full bg-secondary/30 border border-border/30">
                        {step.duration}
                      </span>
                    </div>
                    <h3 className="text-xl font-light mb-2 text-foreground">{step.title}</h3>
                    <p className="text-muted-foreground/80 leading-relaxed font-light">
                      {step.description}
                    </p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
