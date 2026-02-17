import { motion } from "framer-motion";
import { Clock, TrendingDown, Expand, Gauge, ShieldCheck } from "lucide-react";

const results = [
  {
    icon: Clock,
    stat: "15+ Hours",
    label: "Saved Weekly",
    description: "Reclaim your time by automating and delegating daily operations.",
  },
  {
    icon: TrendingDown,
    stat: "40-60%",
    label: "Cost Reduction",
    description: "AI automation dramatically reduces the cost of operational execution.",
  },
  {
    icon: Expand,
    stat: "10x",
    label: "Scalability",
    description: "Systems that grow with you — no hiring, no training, no overhead.",
  },
  {
    icon: Gauge,
    stat: "99%",
    label: "Execution Rate",
    description: "AI doesn't forget. Workflows execute with precision, every time.",
  },
  {
    icon: ShieldCheck,
    stat: "Full",
    label: "Control Retained",
    description: "You own the systems. Complete visibility and control over every process.",
  },
];

export const Results = () => {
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
            Results & Outcomes
          </span>
          <h2 className="text-4xl md:text-5xl lg:text-6xl font-light tracking-tight text-foreground">
            The Results That{" "}
            <span className="font-semibold underline-curve">Actually Matter.</span>
          </h2>
        </motion.div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl mx-auto">
          {results.map((result, index) => (
            <motion.div
              key={result.label}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, delay: index * 0.1 }}
              className="group text-center p-8 rounded-2xl bg-card/30 border border-border/30 hover:border-primary/30 transition-all duration-500"
            >
              <result.icon className="w-10 h-10 text-primary/50 mx-auto mb-6 group-hover:text-primary/80 transition-colors duration-500" strokeWidth={1.5} />
              <div className="text-3xl font-light text-primary/90 mb-2">{result.stat}</div>
              <h3 className="text-lg font-light mb-3 text-foreground">{result.label}</h3>
              <p className="text-sm text-muted-foreground/80 leading-relaxed">
                {result.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};
