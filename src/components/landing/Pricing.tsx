import { motion } from "framer-motion";
import { ArrowRight, Lock, Users } from "lucide-react";

const CALENDLY_URL = "https://calendly.com/frustfreeopsdiscoverycall/discovery-call";

export const Pricing = () => {
  return (
    <section className="py-32 lg:py-40 relative">
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-secondary/20 to-transparent" />
      
      <div className="container px-6 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8 }}
          className="text-center max-w-4xl mx-auto mb-20"
        >
          <span className="text-primary/80 text-xs font-medium tracking-[0.2em] uppercase mb-6 block">
            Work With Us
          </span>
          <h2 className="text-4xl md:text-5xl lg:text-6xl font-light tracking-tight text-foreground">
            Built for{" "}
            <span className="font-semibold underline-curve">Serious Partners.</span>
          </h2>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="max-w-3xl mx-auto"
        >
          <div className="relative p-12 md:p-16 rounded-2xl bg-card/30 border border-border/30 overflow-hidden">
            <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full blur-3xl" />

            <div className="relative z-10 text-center">
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-10">
                <Lock className="w-8 h-8 text-primary/70" strokeWidth={1.5} />
              </div>

              <h3 className="text-2xl font-light mb-6 text-foreground">Consultation First</h3>

              <p className="text-lg text-muted-foreground leading-relaxed mb-10 max-w-2xl mx-auto">
                We only onboard a limited number of clients per month, and engagement details are discussed privately 
                during your operations discovery call.
              </p>

              <div className="inline-flex items-center gap-2 px-5 py-2.5 mb-10 rounded-full bg-primary/10 border border-primary/20">
                <Users className="w-4 h-4 text-primary/80" strokeWidth={1.5} />
                <span className="text-sm text-primary/90 font-light">
                  Limited: 5 clients per month
                </span>
              </div>

              <div className="flex justify-center">
                <a
                  href={CALENDLY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group relative inline-flex items-center gap-3 px-10 py-4 rounded-xl text-primary-foreground font-medium overflow-hidden"
                >
                  <div className="absolute inset-0 rounded-xl overflow-hidden">
                    <div className="absolute inset-[-2px] rounded-xl bg-gradient-to-r from-white/20 via-white/60 to-white/20 animate-border-spin-linear" />
                    <div className="absolute inset-[1px] rounded-xl bg-primary" />
                  </div>
                  <span className="relative z-10">Book an Operations Audit</span>
                  <ArrowRight className="relative z-10 w-5 h-5 transition-transform group-hover:translate-x-1" />
                </a>
              </div>
              <p className="text-sm text-muted-foreground/50 mt-6 font-light italic">
                CEO video testimonials shared privately during consultation.
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};
