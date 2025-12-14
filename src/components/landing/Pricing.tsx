import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ArrowRight, Lock, Users } from "lucide-react";

const CALENDLY_URL = "https://calendly.com/frustfreeopsdiscoverycall/discovery-call";

export const Pricing = () => {
  return (
    <section className="py-24 lg:py-32 relative bg-muted/30">
      <div className="container px-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-3xl mx-auto mb-16"
        >
          <span className="text-primary text-sm font-semibold tracking-wide uppercase mb-4 block">
            Work With Us
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-6 text-foreground">
            Built for{" "}
            <span className="text-gradient-primary">Serious Partners</span>
          </h2>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.08 }}
          className="max-w-3xl mx-auto"
        >
          <div className="relative p-10 md:p-14 rounded-2xl bg-card shadow-card-hover overflow-hidden">
            <div className="relative z-10 text-center">
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-8">
                <Lock className="w-8 h-8 text-primary" />
              </div>

              <h3 className="text-2xl font-bold mb-6 text-foreground">Consultation First</h3>

              <p className="text-lg text-muted-foreground leading-relaxed mb-8 max-w-2xl mx-auto">
                We only onboard a limited number of clients per month, and engagement details are discussed privately 
                during your operations discovery call. This ensures we're the right fit for your needs.
              </p>

              {/* Limited onboarding badge */}
              <div className="inline-flex items-center gap-2 px-4 py-2 mb-8 rounded-full bg-primary/10 border border-primary/20">
                <Users className="w-4 h-4 text-primary" />
                <span className="text-sm text-primary font-medium">
                  Limited onboarding: 5 clients per month
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <Button variant="premium" size="xl" className="group" asChild>
                  <a href={CALENDLY_URL} target="_blank" rel="noopener noreferrer">
                    Book a Call
                    <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1" />
                  </a>
                </Button>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};