import { motion } from "framer-motion";
import { Cpu, Shield, UserCheck, Zap, Settings, Users } from "lucide-react";

const indicators = [
  { icon: Cpu, label: "AI-Powered" },
  { icon: Shield, label: "NDA Protected" },
  { icon: UserCheck, label: "Elite Operators" },
  { icon: Zap, label: "Custom Automations" },
  { icon: Settings, label: "Fully Managed" },
  { icon: Users, label: "Dedicated Team" },
];

export const TrustIndicators = () => {
  return (
    <section className="py-20 relative border-y border-border/20">
      <div className="container px-6">
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 1 }}
          className="flex flex-wrap justify-center items-center gap-10 md:gap-16"
        >
          {indicators.map((indicator, index) => (
            <motion.div
              key={indicator.label}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: index * 0.1 }}
              className="flex items-center gap-3 text-foreground/90"
            >
              <indicator.icon className="w-5 h-5 text-primary" strokeWidth={1.5} />
              <span className="text-sm font-medium tracking-wide">{indicator.label}</span>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
};
