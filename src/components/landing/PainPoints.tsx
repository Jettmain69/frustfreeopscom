import { motion } from "framer-motion";
import { Clock, Brain, AlertTriangle, Flame, Shuffle } from "lucide-react";

const painPoints = [
  {
    icon: Clock,
    title: "Founder Overload",
    description: "You're buried in daily tasks that don't move the needle. Strategic thinking is impossible.",
  },
  {
    icon: Shuffle,
    title: "Manual Processes",
    description: "Repetitive workflows eating hours every day. No automation, no systems — just grind.",
  },
  {
    icon: AlertTriangle,
    title: "Operational Bottlenecks",
    description: "Every task routes through you. Your business can't scale because you're the bottleneck.",
  },
  {
    icon: Flame,
    title: "Burnout & Chaos",
    description: "Firefighting daily. Dropping balls. Working 12-hour days while revenue plateaus.",
  },
  {
    icon: Brain,
    title: "No Systems in Place",
    description: "Ad-hoc processes, no documentation, no automation. Everything depends on memory.",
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
          <span className="text-primary/80 text-xs font-medium tracking-[0.2em] uppercase mb-6 block">
            The Problem
          </span>
          <h2 className="text-4xl md:text-5xl lg:text-6xl font-light tracking-tight mb-8 text-foreground">
            Your Operations Are{" "}
            <span className="font-semibold underline-curve">Holding You Back.</span>
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed">
            You built a business to create freedom — not to drown in operations.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl mx-auto">
          {painPoints.map((point, index) => (
            <motion.div
              key={point.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, delay: index * 0.1 }}
              className="group p-10 rounded-2xl bg-card/30 border border-border/30 hover:border-destructive/30 transition-all duration-500"
            >
              <point.icon className="w-10 h-10 text-destructive/50 mb-6 group-hover:text-destructive/80 transition-colors duration-500" strokeWidth={1.5} />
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
