import { useState } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ArrowRight, Lock, Users } from "lucide-react";
import { CalendlyModal } from "@/components/CalendlyModal";

export const Pricing = () => {
  const [isCalendlyOpen, setIsCalendlyOpen] = useState(false);

  return (
    <>
      <section className="py-24 lg:py-32 relative bg-charcoal">
        <div className="container px-6">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center max-w-3xl mx-auto mb-16"
          >
            <span className="text-gold text-sm font-medium tracking-widest uppercase mb-4 block">
              Work With Us
            </span>
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-serif mb-6">
              Built for{" "}
              <span className="text-gradient-gold">Serious Partners</span>
            </h2>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="max-w-3xl mx-auto"
          >
            <div className="relative p-10 md:p-14 rounded-2xl bg-background border border-gold/30 shadow-gold overflow-hidden">
              {/* Decorative elements */}
              <div className="absolute top-0 right-0 w-64 h-64 bg-gold/5 rounded-full blur-3xl" />
              <div className="absolute bottom-0 left-0 w-48 h-48 bg-gold/5 rounded-full blur-3xl" />

              <div className="relative z-10 text-center">
                <div className="w-16 h-16 rounded-full bg-gold/10 flex items-center justify-center mx-auto mb-8">
                  <Lock className="w-8 h-8 text-gold" />
                </div>

                <h3 className="text-2xl font-serif mb-6">Consultation First</h3>

                <p className="text-lg text-muted-foreground leading-relaxed mb-8 max-w-2xl mx-auto">
                  We only onboard a limited number of clients per month, and engagement details are discussed privately 
                  during your operations discovery call. This ensures we're the right fit for your needs.
                </p>

                {/* Limited onboarding badge */}
                <div className="inline-flex items-center gap-2 px-4 py-2 mb-8 rounded-full bg-gold/10 border border-gold/20">
                  <Users className="w-4 h-4 text-gold" />
                  <span className="text-sm text-gold font-medium">
                    Limited onboarding: 5 clients per month
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                  <Button 
                    variant="luxury" 
                    size="xl" 
                    className="group"
                    onClick={() => setIsCalendlyOpen(true)}
                  >
                    Book a Call
                    <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1" />
                  </Button>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <CalendlyModal open={isCalendlyOpen} onOpenChange={setIsCalendlyOpen} />
    </>
  );
};
