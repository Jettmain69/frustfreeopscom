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
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-3xl mx-auto mb-16"
        >
          <span className="text-primary text-sm font-medium tracking-wide uppercase mb-4 block">
            Our Guarantees
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight mb-6 text-foreground">
            Your Investment,{" "}
            <span className="text-gradient-blue italic">Protected</span>
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed">
            We stand behind our service with guarantees that eliminate your risk entirely.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-3 gap-6 max-w-6xl mx-auto">
          {guarantees.map((guarantee, index) => (
            <motion.div
              key={guarantee.title}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: index * 0.1 }}
              className="group text-center p-8 rounded-2xl bg-gradient-card border border-border/50 hover:border-primary/30 hover:shadow-card-hover transition-all duration-300"
            >
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-6 group-hover:glow-blue transition-all duration-300">
                <guarantee.icon className="w-8 h-8 text-primary" />
              </div>
              <h3 className="text-xl font-semibold mb-4 text-foreground">{guarantee.title}</h3>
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