import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ArrowRight, Lock, Users } from "lucide-react";

const CALENDLY_URL = "https://calendly.com/frustfreeopsdiscoverycall/discovery-call";

export const FinalCTA = () => {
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
          className="max-w-3xl mx-auto text-center"
        >
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight mb-6 text-foreground">
            Ready to{" "}
            <span className="text-gradient-blue italic">Reclaim Your Time?</span>
          </h2>
          <p className="text-lg text-muted-foreground mb-8 leading-relaxed max-w-2xl mx-auto">
            Join the select group of founders who've eliminated operational bottlenecks 
            and scaled their impact. Book a call to discuss your needs.
          </p>

          {/* Limited onboarding badge */}
          <div className="inline-flex items-center gap-2 px-4 py-2 mb-8 rounded-full bg-primary/10 border border-primary/20">
            <Users className="w-4 h-4 text-primary" />
            <span className="text-sm text-primary font-medium">
              Limited onboarding: 5 clients per month
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-12">
            <Button variant="premium" size="xl" className="group" asChild>
              <a href={CALENDLY_URL} target="_blank" rel="noopener noreferrer">
                Book a Call
                <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1" />
              </a>
            </Button>
          </div>

          {/* NDA and Confidentiality notice */}
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="pt-12 border-t border-border/50"
          >
            <div className="flex items-center justify-center gap-2 mb-4">
              <Lock className="w-4 h-4 text-primary" />
              <span className="text-sm font-medium text-primary">Private & Confidential</span>
            </div>
            <p className="text-sm text-muted-foreground max-w-xl mx-auto leading-relaxed">
              All conversations and client information are protected under strict NDA. 
              We maintain complete confidentiality throughout the discovery process and engagement.
            </p>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
};