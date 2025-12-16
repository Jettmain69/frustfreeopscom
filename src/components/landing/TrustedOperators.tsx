import { motion } from "framer-motion";
import { CheckCircle, Play } from "lucide-react";

const proofPoints = [
  "Backend operations support for TheTradingGeek — a 7-figure YouTube brand",
  "Operational execution partner for 1% Club",
  "CEO video testimonials available during your consultation",
];

export const TrustedOperators = () => {
  return (
    <section className="py-32 lg:py-40 relative">
      <div className="container px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8 }}
          className="text-center max-w-4xl mx-auto mb-16"
        >
          <span className="text-primary/80 text-xs font-medium tracking-[0.2em] uppercase mb-6 block">
            Proven Track Record
          </span>
          <h2 className="text-4xl md:text-5xl lg:text-6xl font-light tracking-tight text-foreground">
            Trusted by Operators Running{" "}
            <span className="font-semibold underline-curve">Real Scale.</span>
          </h2>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="max-w-2xl mx-auto"
        >
          <div className="p-8 md:p-12 rounded-2xl bg-card/30 border border-border/30">
            <ul className="space-y-6">
              {proofPoints.map((point, index) => (
                <motion.li
                  key={index}
                  initial={{ opacity: 0, x: -20 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: 0.3 + index * 0.1 }}
                  className="flex items-start gap-4"
                >
                  {index === 2 ? (
                    <Play className="w-5 h-5 text-primary/70 flex-shrink-0 mt-0.5" strokeWidth={1.5} />
                  ) : (
                    <CheckCircle className="w-5 h-5 text-primary/70 flex-shrink-0 mt-0.5" strokeWidth={1.5} />
                  )}
                  <span className="text-lg text-foreground/90 font-light leading-relaxed">
                    {point}
                  </span>
                </motion.li>
              ))}
            </ul>
          </div>
        </motion.div>
      </div>
    </section>
  );
};
