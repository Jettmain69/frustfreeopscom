import { motion } from "framer-motion";
import { TrendingUp, Clock, Target, Users } from "lucide-react";

const results = [
  {
    icon: Clock,
    stat: "4+ Hours",
    label: "Daily Time Reclaimed",
    description: "Stop spending mornings on inbox and admin. Focus on what actually grows revenue.",
  },
  {
    icon: TrendingUp,
    stat: "100%",
    label: "Execution Consistency",
    description: "Your SOPs executed flawlessly, every single day. No more dropped balls.",
  },
  {
    icon: Target,
    stat: "Zero",
    label: "Operational Bottlenecks",
    description: "Remove yourself from daily execution. Scale without being the limiting factor.",
  },
  {
    icon: Users,
    stat: "1:1",
    label: "Dedicated Support",
    description: "Your operator knows your business inside out. Not juggling multiple clients.",
  },
];

export const Results = () => {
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
            Why Clients Choose Us
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-6 text-foreground">
            The Results That{" "}
            <span className="text-gradient-primary">Actually Matter</span>
          </h2>
        </motion.div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 max-w-6xl mx-auto">
          {results.map((result, index) => (
            <motion.div
              key={result.label}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: index * 0.08 }}
              className="text-center p-8 rounded-lg bg-card shadow-card hover:shadow-card-hover transition-all duration-300"
            >
              <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-6">
                <result.icon className="w-7 h-7 text-primary" />
              </div>
              <div className="text-3xl font-bold text-gradient-primary mb-2">{result.stat}</div>
              <h3 className="text-lg font-semibold mb-3 text-foreground">{result.label}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {result.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};