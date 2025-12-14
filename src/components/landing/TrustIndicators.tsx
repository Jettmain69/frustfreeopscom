import { motion } from "framer-motion";
import { Clock, Shield, UserCheck, Award, FileCheck, Users } from "lucide-react";

const indicators = [
  { icon: Clock, label: "160hrs/month" },
  { icon: Shield, label: "NDA Protected" },
  { icon: UserCheck, label: "48hr Replacement" },
  { icon: Award, label: "Trained Operators" },
  { icon: FileCheck, label: "SOP Execution" },
  { icon: Users, label: "Backup Included" },
];

export const TrustIndicators = () => {
  return (
    <section className="py-16 relative bg-background">
      <div className="container px-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="flex flex-wrap justify-center items-center gap-8 md:gap-12"
        >
          {indicators.map((indicator, index) => (
            <motion.div
              key={indicator.label}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: index * 0.05 }}
              className="flex items-center gap-3 text-muted-foreground"
            >
              <indicator.icon className="w-5 h-5 text-primary" />
              <span className="text-sm font-medium">{indicator.label}</span>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
};