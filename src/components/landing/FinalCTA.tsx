import { motion } from "framer-motion";
import { ArrowRight, Lock, Users } from "lucide-react";

const CALENDLY_URL = "https://calendly.com/frustfreeopsdiscoverycall/discovery-call";

export const FinalCTA = () => {
  return (
    <section className="py-32 lg:py-40 relative">
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-secondary/20 to-transparent" />
      
      <div className="container px-6 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8 }}
          className="max-w-4xl mx-auto text-center"
        >
          <h2 className="text-4xl md:text-5xl lg:text-6xl font-light tracking-tight mb-8 text-foreground">
            Ready to{" "}
            <span className="font-semibold underline-curve">Reclaim Your Time?</span>
          </h2>
          <p className="text-lg text-muted-foreground mb-10 leading-relaxed max-w-2xl mx-auto font-light">
            Join the select group of founders who've eliminated operational bottlenecks 
            and scaled their impact.
          </p>

          <div className="inline-flex items-center gap-2 px-5 py-2.5 mb-10 rounded-full bg-primary/10 border border-primary/20">
            <Users className="w-4 h-4 text-primary/80" strokeWidth={1.5} />
            <span className="text-sm text-primary/90 font-light">
              Limited: 5 clients per month
            </span>
          </div>

          <div className="flex justify-center mb-16">
            <a
              href={CALENDLY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="group relative inline-flex items-center gap-3 px-10 py-4 rounded-xl text-primary-foreground font-medium overflow-hidden hover:shadow-[0_0_30px_rgba(255,255,255,0.15)] transition-shadow duration-500"
            >
              <div className="absolute inset-0 rounded-xl overflow-hidden">
                <div className="absolute inset-[-2px] rounded-xl bg-gradient-to-r from-white/20 via-white/60 to-white/20 animate-border-spin-linear" />
                <div className="absolute inset-[1px] rounded-xl bg-primary" />
              </div>
              <span className="relative z-10">Book an Operations Audit</span>
              <ArrowRight className="relative z-10 w-5 h-5 transition-transform group-hover:translate-x-1" />
            </a>
          </div>

          <p className="text-sm text-muted-foreground/60 mb-12 font-light italic">
            CEO video testimonials shared privately during consultation.
          </p>

          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.3 }}
            className="pt-12 border-t border-border/30"
          >
            <div className="flex items-center justify-center gap-2 mb-4">
              <Lock className="w-4 h-4 text-primary/70" strokeWidth={1.5} />
              <span className="text-sm font-light text-primary/80">Private & Confidential</span>
            </div>
            <p className="text-sm text-muted-foreground/60 max-w-xl mx-auto leading-relaxed font-light">
              All conversations and client information are protected under strict NDA. 
              Complete confidentiality throughout discovery and engagement.
            </p>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
};
