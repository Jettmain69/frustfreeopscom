import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ArrowRight, Clock, Shield, Zap } from "lucide-react";

export const TrialOffer = () => {
  return (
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
                Start With a{" "}
                <span className="text-gradient-gold">2-Week Execution Trial</span>
              </h2>

              <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-8 leading-relaxed">
                Experience the power of dedicated operational support before making a long-term 
                commitment. See exactly how we execute on your systems and processes.
              </p>

              <div className="grid sm:grid-cols-3 gap-6 mb-10">
                <div className="flex flex-col items-center p-4">
                  <Clock className="w-8 h-8 text-gold mb-3" />
                  <span className="text-sm text-muted-foreground">2 Weeks Duration</span>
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

              <div className="text-4xl font-serif text-gradient-gold mb-6">$900</div>

              <Button variant="luxury" size="xl" className="group">
                Request Availability
                <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1" />
              </Button>

              <p className="text-sm text-muted-foreground mt-6">
                We only accept 3-5 new clients per cohort. Apply early to secure your spot.
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};
