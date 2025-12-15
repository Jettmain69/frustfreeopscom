import { motion } from "framer-motion";
import { Clock, Brain, AlertTriangle, Users } from "lucide-react";

const painPoints = [
  {
    icon: Clock,
    title: "Drowning in Daily Tasks",
    description: "You're spending 4+ hours daily on operations that don't move the needle.",
  },
  {
    icon: Brain,
    title: "Mental Bandwidth Drained",
    description: "Your strategic thinking is hijacked by inbox management and firefighting.",
  },
  {
    icon: AlertTriangle,
    title: "Inconsistent Execution",
    description: "Freelancers disappear. Agencies overpromise. Your operations remain unreliable.",
  },
  {
    icon: Users,
    title: "Can't Trust Delegation",
    description: "You've been burned before. Now you do everything yourself, limiting growth.",
  },
];

export const PainPoints = () => {
  return (
    <section className="py-32 lg:py-40 relative">
      <div className="container px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8 }}
          className="text-center max-w-4xl mx-auto mb-20"
        >
          <h2 className="text-4xl md:text-5xl lg:text-6xl font-light tracking-tight mb-8 text-foreground">
            You Didn't Build a Business to{" "}
            <span className="font-semibold underline-curve">Babysit Operations.</span>
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed">
            Yet here you are — the highest-paid assistant in your own company.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-2 gap-6 max-w-5xl mx-auto">
          {painPoints.map((point, index) => (
            <motion.div
              key={point.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, delay: index * 0.1 }}
              className="group p-10 rounded-2xl bg-card/30 border border-border/30 hover:border-primary/30 transition-all duration-500"
            >
              <point.icon className="w-10 h-10 text-primary/50 mb-6 group-hover:text-primary/80 transition-colors duration-500" strokeWidth={1.5} />
              <h3 className="text-xl font-light mb-3 text-foreground">{point.title}</h3>
              <p className="text-muted-foreground/80 leading-relaxed">
                {point.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};
