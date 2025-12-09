import { motion } from "framer-motion";
import { X, Check } from "lucide-react";

const comparisons = [
  {
    others: "Freelancers who disappear mid-project",
    us: "Dedicated operators with backup VAs included",
  },
  {
    others: "Agencies charging for strategy you don't need",
    us: "Pure execution — we follow your systems",
  },
  {
    others: "Cheap VAs requiring constant micromanagement",
    us: "Trained professionals requiring minimal oversight",
  },
  {
    others: "Inconsistent quality and availability",
    us: "160 hours/month of reliable, full-time support",
  },
  {
    others: "No replacement if things go wrong",
    us: "48-hour replacement guarantee, no questions",
  },
  {
    others: "Generic assistants learning on your dime",
    us: "Pre-trained operators ready for immediate impact",
  },
];

export const WhyDifferent = () => {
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
            The Difference
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-serif mb-6">
            We're Not a VA Service.{" "}
            <span className="text-gradient-gold">We're Your Operations Team.</span>
          </h2>
        </motion.div>

        <div className="max-w-5xl mx-auto">
          <div className="grid md:grid-cols-2 gap-8">
            {/* Others column */}
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="space-y-4"
            >
              <h3 className="text-lg font-medium text-muted-foreground mb-6 pb-4 border-b border-border">
                Traditional Options
              </h3>
              {comparisons.map((item, index) => (
                <div key={index} className="flex items-start gap-3 text-muted-foreground">
                  <X className="w-5 h-5 text-destructive/70 flex-shrink-0 mt-0.5" />
                  <span className="text-sm">{item.others}</span>
                </div>
              ))}
            </motion.div>

            {/* Us column */}
            <motion.div
              initial={{ opacity: 0, x: 30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="space-y-4"
            >
              <h3 className="text-lg font-medium text-gold mb-6 pb-4 border-b border-gold/30">
                Frust Free Ops
              </h3>
              {comparisons.map((item, index) => (
                <div key={index} className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-gold flex-shrink-0 mt-0.5" />
                  <span className="text-sm">{item.us}</span>
                </div>
              ))}
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
};
