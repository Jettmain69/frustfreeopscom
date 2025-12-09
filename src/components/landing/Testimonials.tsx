import { motion } from "framer-motion";
import { Play, Quote } from "lucide-react";

export const Testimonials = () => {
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
            Partner Testimonials
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-serif mb-6">
            Hear From Our{" "}
            <span className="text-gradient-gold">Partners</span>
          </h2>
        </motion.div>

        <div className="max-w-4xl mx-auto">
          {/* Video testimonial placeholder */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="relative aspect-video rounded-lg bg-gradient-card border border-border overflow-hidden group cursor-pointer"
          >
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="text-center">
                <div className="w-20 h-20 rounded-full bg-gold/20 flex items-center justify-center mx-auto mb-4 group-hover:bg-gold/30 transition-colors">
                  <Play className="w-8 h-8 text-gold ml-1" />
                </div>
                <p className="text-muted-foreground text-sm">
                  Video introduction from TheTradingGeek
                </p>
              </div>
            </div>
            <div className="absolute inset-0 bg-gold/5 opacity-0 group-hover:opacity-100 transition-opacity" />
          </motion.div>

          {/* Written testimonial */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="mt-12 p-8 rounded-lg bg-gradient-card border border-border"
          >
            <Quote className="w-10 h-10 text-gold/30 mb-6" />
            <blockquote className="text-xl font-serif leading-relaxed mb-6">
              "Frust Free Ops transformed our backend operations. What used to consume my entire 
              morning is now handled before I even open my laptop. The consistency is remarkable — 
              I finally trust that things get done without my involvement."
            </blockquote>
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-gold/20 flex items-center justify-center">
                <span className="text-gold font-serif">TG</span>
              </div>
              <div>
                <p className="font-medium">Trading Brand Founder</p>
                <p className="text-sm text-muted-foreground">7-Figure Trading Education Company</p>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};
