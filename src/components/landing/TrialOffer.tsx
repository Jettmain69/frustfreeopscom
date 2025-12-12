import { useState } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ArrowRight, Clock, Shield, Zap, Users } from "lucide-react";
import { CalendlyModal } from "@/components/CalendlyModal";

export const TrialOffer = () => {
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
            className="max-w-4xl mx-auto"
          >
            <div className="relative p-10 md:p-16 rounded-2xl bg-background border border-gold/30 shadow-gold overflow-hidden">
              {/* Decorative elements */}
              <div className="absolute top-0 right-0 w-64 h-64 bg-gold/5 rounded-full blur-3xl" />
              <div className="absolute bottom-0 left-0 w-48 h-48 bg-gold/5 rounded-full blur-3xl" />

              <div className="relative z-10 text-center">
                <span className="inline-flex items-center gap-2 px-4 py-2 mb-6 rounded-full border border-gold/30 bg-gold/5 text-gold text-sm font-medium">
                  <Zap className="w-4 h-4" />
                  Limited Availability
                </span>

                <h2 className="text-3xl md:text-4xl lg:text-5xl font-serif mb-6">
                  Experience Our{" "}
                  <span className="text-gradient-gold">Operational Takeover</span>
                </h2>

                <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-8 leading-relaxed">
                  See exactly how our premium Executive Assistants execute on your systems and processes. 
                  Trial options and terms are discussed privately during your consultation.
                </p>

                <div className="grid sm:grid-cols-3 gap-6 mb-10">
                  <div className="flex flex-col items-center p-4">
                    <Clock className="w-8 h-8 text-gold mb-3" />
                    <span className="text-sm text-muted-foreground">Flexible Duration</span>
                  </div>
                  <div className="flex flex-col items-center p-4">
                    <Shield className="w-8 h-8 text-gold mb-3" />
                    <span className="text-sm text-muted-foreground">Risk-Free Assessment</span>
                  </div>
                  <div className="flex flex-col items-center p-4">
                    <Zap className="w-8 h-8 text-gold mb-3" />
                    <span className="text-sm text-muted-foreground">Immediate Start</span>
                  </div>
                </div>

                {/* Limited onboarding badge */}
                <div className="inline-flex items-center gap-2 px-4 py-2 mb-8 rounded-full bg-gold/10 border border-gold/20">
                  <Users className="w-4 h-4 text-gold" />
                  <span className="text-sm text-gold font-medium">
                    Limited onboarding: 5 clients per month
                  </span>
                </div>

                <div className="block">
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

                <p className="text-sm text-muted-foreground mt-6">
                  Consultation first. We discuss terms after understanding your operational needs.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <CalendlyModal open={isCalendlyOpen} onOpenChange={setIsCalendlyOpen} />
    </>
  );
};
