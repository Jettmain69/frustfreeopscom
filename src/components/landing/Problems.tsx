import { motion } from "framer-motion";
import { X, ArrowRight, CheckCircle } from "lucide-react";

const problems = [
  {
    problem: "Inbox chaos consuming your mornings",
    solution: "Zero-inbox management with priority filtering",
  },
  {
    problem: "Client onboarding falling through cracks",
    solution: "Systematic onboarding execution, every time",
  },
  {
    problem: "Team coordination eating your hours",
    solution: "Complete calendar and team management",
  },
  {
    problem: "Administrative tasks piling up",
    solution: "Daily admin execution on autopilot",
  },
  {
    problem: "Document management nightmare",
    solution: "Organized file systems and documentation",
  },
  {
    problem: "Recurring tasks constantly forgotten",
    solution: "Reliable execution of your SOPs",
  },
];

export const Problems = () => {
  return (
    <section className="py-24 lg:py-32 relative bg-background">
      <div className="container px-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-3xl mx-auto mb-16"
        >
          <span className="text-primary text-sm font-semibold tracking-wide uppercase mb-4 block">
            Problems We Eliminate
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-6 text-foreground">
            From Chaos to{" "}
            <span className="text-gradient-primary">Clockwork Precision</span>
          </h2>
        </motion.div>

        <div className="max-w-4xl mx-auto space-y-4">
          {problems.map((item, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: index * 0.08 }}
              className="grid md:grid-cols-[1fr,auto,1fr] items-center gap-4 p-6 rounded-lg bg-card shadow-card"
            >
              <div className="flex items-center gap-3">
                <X className="w-5 h-5 text-destructive flex-shrink-0" />
                <span className="text-muted-foreground">{item.problem}</span>
              </div>
              <ArrowRight className="w-5 h-5 text-primary hidden md:block" />
              <div className="flex items-center gap-3">
                <CheckCircle className="w-5 h-5 text-primary flex-shrink-0" />
                <span className="text-foreground">{item.solution}</span>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};