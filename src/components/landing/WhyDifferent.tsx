import { motion } from "framer-motion";
import { X, Check } from "lucide-react";

const traditionalOptions = [
  "Freelancers who disappear mid-project",
  "Agencies charging for strategy you don't need",
  "Cheap VAs requiring constant micromanagement",
  "Inconsistent quality and availability",
  "No replacement if things go wrong",
  "Generic assistants learning on your dime",
];

const frustFreeOpsAdvantages = [
  "One dedicated Executive Assistant",
  "Backup VA included",
  "Daily operational execution",
  "SOP-based implementation only",
  "48-hour replacement guarantee",
  "No coding or technical integrations",
];

export const WhyDifferent = () => {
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
            The Difference
          </span>
          <h2 className="text-4xl md:text-5xl lg:text-6xl font-light tracking-tight text-foreground">
            Not a VA Marketplace.{" "}
            <span className="font-semibold underline-curve">Your Dedicated Partner.</span>
          </h2>
        </motion.div>

        <div className="max-w-5xl mx-auto">
          <div className="grid md:grid-cols-2 gap-16">
            {/* Others column */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8 }}
              className="space-y-5"
            >
              <h3 className="text-sm font-medium tracking-[0.15em] uppercase text-muted-foreground/60 mb-8 pb-4 border-b border-border/30">
                Traditional Options
              </h3>
              {traditionalOptions.map((item, index) => (
                <motion.div 
                  key={index} 
                  initial={{ opacity: 0, x: -10 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: index * 0.1 }}
                  className="flex items-start gap-4 text-muted-foreground/70"
                >
                  <X className="w-5 h-5 text-destructive/50 flex-shrink-0 mt-0.5" strokeWidth={1.5} />
                  <span className="font-light">{item}</span>
                </motion.div>
              ))}
            </motion.div>

            {/* Us column */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, delay: 0.2 }}
              className="space-y-5"
            >
              <h3 className="text-sm font-medium tracking-[0.15em] uppercase text-primary/80 mb-8 pb-4 border-b border-primary/30">
                FrustFreeOps
              </h3>
              {frustFreeOpsAdvantages.map((item, index) => (
                <motion.div 
                  key={index}
                  initial={{ opacity: 0, x: 10 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: index * 0.1 }}
                  className="flex items-start gap-4"
                >
                  <Check className="w-5 h-5 text-primary/80 flex-shrink-0 mt-0.5" strokeWidth={1.5} />
                  <span className="font-light text-foreground/90">{item}</span>
                </motion.div>
              ))}
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
};
