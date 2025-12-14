import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ArrowRight, Clock, Shield, Zap, Users } from "lucide-react";

const CALENDLY_URL = "https://calendly.com/frustfreeopsdiscoverycall/discovery-call";

export const TrialOffer = () => {
  return (
    <section className="py-24 lg:py-32 relative">
      {/* Subtle section fade */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-secondary/30 to-transparent" />
      
      <div className="container px-6 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="max-w-4xl mx-auto"
        >
          <div className="relative p-10 md:p-16 rounded-2xl bg-gradient-card border border-border/50 overflow-hidden">
            {/* Subtle glow */}
            <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full blur-3xl" />
            <div className="absolute bottom-0 left-0 w-48 h-48 bg-primary/5 rounded-full blur-3xl" />

            <div className="relative z-10 text-center">
              <span className="inline-flex items-center gap-2 px-4 py-2 mb-6 rounded-full border border-primary/30 bg-primary/10 text-primary text-sm font-medium">
                <Zap className="w-4 h-4" />
                Limited Availability
              </span>

              <h2 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight mb-6 text-foreground">
                Experience Our{" "}
                <span className="text-gradient-blue italic">Operational Takeover</span>
              </h2>

              <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-8 leading-relaxed">
                See exactly how our premium Executive Assistants execute on your systems and processes. 
                Trial options and terms are discussed privately during your consultation.
              </p>

              <div className="grid sm:grid-cols-3 gap-6 mb-10">
                <div className="flex flex-col items-center p-4">
                  <Clock className="w-8 h-8 text-primary mb-3" />
                  <span className="text-sm text-muted-foreground">Flexible Duration</span>
                </div>
                <div className="flex flex-col items-center p-4">
                  <Shield className="w-8 h-8 text-primary mb-3" />
                  <span className="text-sm text-muted-foreground">Risk-Free Assessment</span>
                </div>
                <div className="flex flex-col items-center p-4">
                  <Zap className="w-8 h-8 text-primary mb-3" />
                  <span className="text-sm text-muted-foreground">Immediate Start</span>
                </div>
              </div>

              {/* Limited onboarding badge */}
              <div className="inline-flex items-center gap-2 px-4 py-2 mb-8 rounded-full bg-primary/10 border border-primary/20">
                <Users className="w-4 h-4 text-primary" />
                <span className="text-sm text-primary font-medium">
                  Limited onboarding: 5 clients per month
                </span>
              </div>

              <div className="block">
                <Button variant="premium" size="xl" className="group" asChild>
                  <a href={CALENDLY_URL} target="_blank" rel="noopener noreferrer">
                    Book a Call
                    <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1" />
                  </a>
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
  );
};