import { motion } from "framer-motion";
import { Shield, RefreshCcw, Users } from "lucide-react";

const guarantees = [
  {
    icon: RefreshCcw,
    title: "48-Hour Replacement Guarantee",
    description: "Not satisfied with your operator? We'll deploy a replacement within 48 hours, no questions asked. Your operations never stop.",
  },
  {
    icon: Users,
    title: "Backup Assistant Included",
    description: "Every engagement includes a trained backup VA who knows your systems. Coverage during absences is automatic — not an afterthought.",
  },
  {
    icon: Shield,
    title: "Complete Confidentiality",
    description: "All operators sign comprehensive NDAs. Your business data, client information, and processes remain strictly confidential.",
  },
];

export const Guarantees = () => {
  return (
    <section className="py-24 lg:py-32 relative">
      <div className="container px-6">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-3xl mx-auto mb-16"
        >
          <span className="text-gold text-sm font-medium tracking-widest uppercase mb-4 block">
            Our Guarantees
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-serif mb-6">
            Your Investment,{" "}
            <span className="text-gradient-gold">Protected</span>
          </h2>
          <p className="text-lg text-muted-foreground">
            We stand behind our service with guarantees that eliminate your risk entirely.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-3 gap-6 max-w-6xl mx-auto">
          {guarantees.map((guarantee, index) => (
            <motion.div
              key={guarantee.title}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className="text-center p-8 rounded-lg bg-gradient-card border border-border"
            >
              <div className="w-16 h-16 rounded-full bg-gold/10 flex items-center justify-center mx-auto mb-6">
                <guarantee.icon className="w-8 h-8 text-gold" />
              </div>
              <h3 className="text-xl font-serif mb-4">{guarantee.title}</h3>
              <p className="text-muted-foreground leading-relaxed text-sm">
                {guarantee.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};
