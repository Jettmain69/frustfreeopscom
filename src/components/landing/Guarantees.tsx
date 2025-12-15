import { motion } from "framer-motion";
import { Shield, RefreshCcw, Users } from "lucide-react";

const guarantees = [
  {
    icon: RefreshCcw,
    title: "48-Hour Replacement",
    description: "Not satisfied with your operator? We'll deploy a replacement within 48 hours, no questions asked.",
  },
  {
    icon: Users,
    title: "Backup Assistant Included",
    description: "Every engagement includes a trained backup VA who knows your systems. Coverage is automatic.",
  },
  {
    icon: Shield,
    title: "Complete Confidentiality",
    description: "All operators sign comprehensive NDAs. Your business data remains strictly confidential.",
  },
];

export const Guarantees = () => {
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
            Our Guarantees
          </span>
          <h2 className="text-4xl md:text-5xl lg:text-6xl font-light tracking-tight mb-8 text-foreground">
            Your Investment,{" "}
            <span className="font-semibold underline-curve">Protected.</span>
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed max-w-2xl mx-auto">
            We stand behind our service with guarantees that eliminate your risk entirely.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
          {guarantees.map((guarantee, index) => (
            <motion.div
              key={guarantee.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, delay: index * 0.15 }}
              className="group text-center p-10 rounded-2xl bg-card/30 border border-border/30 hover:border-primary/30 transition-all duration-500"
            >
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-8 group-hover:bg-primary/20 transition-all duration-500">
                <guarantee.icon className="w-8 h-8 text-primary/70" strokeWidth={1.5} />
              </div>
              <h3 className="text-xl font-light mb-4 text-foreground">{guarantee.title}</h3>
              <p className="text-muted-foreground/80 leading-relaxed text-sm">
                {guarantee.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};
