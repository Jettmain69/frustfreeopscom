import { motion } from "framer-motion";
import { Check } from "lucide-react";

const audiences = [
  "Coaches & consultants scaling past $20K/month",
  "Course creators automating delivery & ops",
  "Trading brands needing daily execution",
  "Agency founders drowning in client ops",
  "SaaS founders building ops infrastructure",
  "Digital entrepreneurs ready to systematize",
];

export const WhoWeHelp = () => {
  return (
    <section className="py-32 lg:py-40 relative">
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-secondary/20 to-transparent" />
      
      <div className="container px-6 relative z-10">
        <div className="grid lg:grid-cols-2 gap-20 items-center max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8 }}
          >
            <span className="text-primary/80 text-xs font-medium tracking-[0.2em] uppercase mb-6 block">
              Who This Is For
            </span>
            <h2 className="text-4xl md:text-5xl lg:text-6xl font-light tracking-tight mb-8 text-foreground">
              Built for Founders Who{" "}
              <span className="font-semibold underline-curve">Demand Scale.</span>
            </h2>
            <p className="text-lg text-muted-foreground leading-relaxed">
              We partner with ambitious founders who know that operations is the bottleneck 
              between where they are and where they want to be.
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.2 }}
            className="space-y-4"
          >
            {audiences.map((audience, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, x: 20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: 0.1 * index }}
                className="flex items-center gap-4 p-5 rounded-xl bg-card/30 border border-border/30 backdrop-blur-sm hover:border-primary/30 transition-all duration-500"
              >
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <Check className="w-4 h-4 text-primary/80" strokeWidth={1.5} />
                </div>
                <span className="text-foreground/90 font-light">{audience}</span>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </div>
    </section>
  );
};
