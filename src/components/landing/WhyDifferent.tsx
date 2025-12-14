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
  "No coding, automation, or technical integrations",
];

export const WhyDifferent = () => {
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
            The Difference
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-6 text-foreground">
            We're Not a VA Marketplace.{" "}
            <span className="text-gradient-primary">We're Your Dedicated Executive Assistant.</span>
          </h2>
        </motion.div>

        <div className="max-w-5xl mx-auto">
          <div className="grid md:grid-cols-2 gap-8">
            {/* Others column */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="space-y-4"
            >
              <h3 className="text-lg font-semibold text-muted-foreground mb-6 pb-4 border-b border-border">
                Traditional Options
              </h3>
              {traditionalOptions.map((item, index) => (
                <div key={index} className="flex items-start gap-3 text-muted-foreground">
                  <X className="w-5 h-5 text-destructive/70 flex-shrink-0 mt-0.5" />
                  <span className="text-sm">{item}</span>
                </div>
              ))}
            </motion.div>

            {/* Us column */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.08 }}
              className="space-y-4"
            >
              <h3 className="text-lg font-semibold text-primary mb-6 pb-4 border-b border-primary/30">
                FrustFreeOps
              </h3>
              {frustFreeOpsAdvantages.map((item, index) => (
                <div key={index} className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
                  <span className="text-sm text-foreground">{item}</span>
                </div>
              ))}
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
};
