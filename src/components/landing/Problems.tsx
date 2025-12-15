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
    <section className="py-32 lg:py-40 relative">
      <div className="container px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8 }}
          className="text-center max-w-4xl mx-auto mb-20"
        >
          <span className="text-primary/80 text-xs font-medium tracking-[0.2em] uppercase mb-6 block">
            Problems We Eliminate
          </span>
          <h2 className="text-4xl md:text-5xl lg:text-6xl font-light tracking-tight text-foreground">
            From Chaos to{" "}
            <span className="font-semibold underline-curve">Clockwork Precision.</span>
          </h2>
        </motion.div>

        <div className="max-w-4xl mx-auto space-y-4">
          {problems.map((item, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, delay: index * 0.1 }}
              className="grid md:grid-cols-[1fr,auto,1fr] items-center gap-4 p-6 rounded-xl bg-card/30 border border-border/30 backdrop-blur-sm hover:border-primary/30 transition-all duration-500"
            >
              <div className="flex items-center gap-4">
                <X className="w-5 h-5 text-destructive/60 flex-shrink-0" strokeWidth={1.5} />
                <span className="text-muted-foreground/80 font-light">{item.problem}</span>
              </div>
              <ArrowRight className="w-5 h-5 text-primary/50 hidden md:block" strokeWidth={1.5} />
              <div className="flex items-center gap-4">
                <CheckCircle className="w-5 h-5 text-primary/80 flex-shrink-0" strokeWidth={1.5} />
                <span className="text-foreground/90 font-light">{item.solution}</span>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};
