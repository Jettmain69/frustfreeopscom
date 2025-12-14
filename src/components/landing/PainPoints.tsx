import { motion } from "framer-motion";
import { Clock, Brain, AlertTriangle, Users } from "lucide-react";

const painPoints = [
  {
    icon: Clock,
    title: "Drowning in Daily Tasks",
    description: "You're spending 4+ hours daily on operations that don't move the needle forward.",
  },
  {
    icon: Brain,
    title: "Mental Bandwidth Drained",
    description: "Your strategic thinking is hijacked by inbox management and administrative firefighting.",
  },
  {
    icon: AlertTriangle,
    title: "Inconsistent Execution",
    description: "Freelancers disappear. Agencies overpromise. Your operations remain unreliable.",
  },
  {
    icon: Users,
    title: "Can't Trust Delegation",
    description: "You've been burned before. Now you do everything yourself, limiting your growth.",
  },
];

export const PainPoints = () => {
  return (
    <section className="py-24 lg:py-32 relative">
      <div className="container px-6">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-3xl mx-auto mb-16"
        >
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight mb-6 text-foreground">
            You Didn't Build a Business to{" "}
            <span className="text-gradient-blue">Babysit Operations</span>
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed">
            Yet here you are — the highest-paid assistant in your own company.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-2 gap-6 max-w-5xl mx-auto">
          {painPoints.map((point, index) => (
            <motion.div
              key={point.title}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: index * 0.1 }}
              className="group p-8 rounded-2xl bg-gradient-card border border-border/50 hover:border-primary/30 hover:shadow-card-hover transition-all duration-300"
            >
              <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-5 group-hover:glow-blue transition-all duration-300">
                <point.icon className="w-6 h-6 text-primary" />
              </div>
              <h3 className="text-xl font-semibold mb-3 text-foreground">{point.title}</h3>
              <p className="text-muted-foreground leading-relaxed">
                {point.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};