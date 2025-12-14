import { motion } from "framer-motion";
import { MessageSquare, UserCheck, Cog, Rocket } from "lucide-react";

const steps = [
  {
    icon: MessageSquare,
    step: "01",
    title: "Discovery Call",
    description: "We discuss your operational pain points, current processes, and determine if we're the right fit for your business.",
    duration: "30 minutes",
  },
  {
    icon: UserCheck,
    step: "02",
    title: "Operator Matching",
    description: "We select and assign a dedicated operator whose skills and experience align with your specific operational needs.",
    duration: "24-48 hours",
  },
  {
    icon: Cog,
    step: "03",
    title: "System Onboarding",
    description: "Your operator learns your tools, SOPs, and communication preferences. We integrate seamlessly into your workflow.",
    duration: "3-5 days",
  },
  {
    icon: Rocket,
    step: "04",
    title: "Full Execution",
    description: "Your operator takes over daily operations. You receive updates, focus on growth, and reclaim your time.",
    duration: "Ongoing",
  },
];

export const Timeline = () => {
  return (
    <section className="py-24 lg:py-32 relative">
      {/* Subtle section fade */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-secondary/30 to-transparent" />
      
      <div className="container px-6 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-3xl mx-auto mb-16"
        >
          <span className="text-primary text-sm font-medium tracking-wide uppercase mb-4 block">
            Client Onboarding
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight mb-6 text-foreground">
            From Call to{" "}
            <span className="text-gradient-blue italic">Execution in Days</span>
          </h2>
        </motion.div>

        <div className="max-w-4xl mx-auto">
          <div className="relative">
            {/* Timeline line */}
            <div className="absolute left-8 top-0 bottom-0 w-px bg-border/50 hidden md:block" />

            <div className="space-y-8">
              {steps.map((step, index) => (
                <motion.div
                  key={step.step}
                  initial={{ opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.6, delay: index * 0.1 }}
                  className="relative flex items-start gap-6 md:gap-8"
                >
                  {/* Step indicator */}
                  <div className="relative z-10 w-16 h-16 rounded-full bg-card border border-primary/30 flex items-center justify-center flex-shrink-0 glow-blue">
                    <step.icon className="w-7 h-7 text-primary" />
                  </div>

                  {/* Content */}
                  <div className="flex-1 pb-8">
                    <div className="flex items-center gap-4 mb-2">
                      <span className="text-primary text-sm font-medium">Step {step.step}</span>
                      <span className="text-xs text-muted-foreground px-2 py-1 rounded-full bg-secondary/50 border border-border/50">
                        {step.duration}
                      </span>
                    </div>
                    <h3 className="text-xl font-semibold mb-2 text-foreground">{step.title}</h3>
                    <p className="text-muted-foreground leading-relaxed">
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