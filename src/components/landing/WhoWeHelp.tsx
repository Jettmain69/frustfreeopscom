import { motion } from "framer-motion";
import { Check } from "lucide-react";

const audiences = [
  "Coaches generating $500K+ annually seeking operational freedom",
  "Course creators scaling beyond 7-figures with complex fulfillment",
  "Trading brands requiring consistent daily execution",
  "Agency founders drowning in client operations",
  "SMMA owners ready to step out of delivery",
  "Entrepreneurs who've outgrown freelancers and VA services",
];

export const WhoWeHelp = () => {
  return (
    <section className="py-24 lg:py-32 relative bg-charcoal">
      <div className="container px-6">
        <div className="grid lg:grid-cols-2 gap-16 items-center max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <span className="text-gold text-sm font-medium tracking-widest uppercase mb-4 block">
              Who This Is For
            </span>
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-serif mb-6">
              Built for Founders Who{" "}
              <span className="text-gradient-gold">Refuse to Stall</span>
            </h2>
            <p className="text-lg text-muted-foreground leading-relaxed">
              We partner with established entrepreneurs who understand the cost of staying 
              stuck in execution. If you're generating serious revenue but spending your days 
              on operations instead of growth, we're built for you.
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="space-y-4"
          >
            {audiences.map((audience, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: 0.1 * index }}
                className="flex items-start gap-4 p-4 rounded-lg bg-background/50 border border-border"
              >
                <div className="w-6 h-6 rounded-full bg-gold/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Check className="w-4 h-4 text-gold" />
                </div>
                <span className="text-foreground">{audience}</span>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </div>
    </section>
  );
};
