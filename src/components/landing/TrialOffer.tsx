import { motion } from "framer-motion";
import { ArrowRight, Clock, Shield, Zap, Users } from "lucide-react";

const CALENDLY_URL = "https://calendly.com/frustfreeopsdiscoverycall/discovery-call";

export const TrialOffer = () => {
  return (
    <section className="py-32 lg:py-40 relative">
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-secondary/20 to-transparent" />
      
      <div className="container px-6 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8 }}
          className="max-w-4xl mx-auto"
        >
          <div className="relative p-12 md:p-16 rounded-2xl bg-card/30 border border-border/30 overflow-hidden">
            <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full blur-3xl" />
            <div className="absolute bottom-0 left-0 w-48 h-48 bg-primary/5 rounded-full blur-3xl" />

            <div className="relative z-10 text-center">
              <span className="inline-flex items-center gap-2 px-4 py-2 mb-8 rounded-full border border-primary/30 bg-primary/10 text-primary/90 text-sm font-light">
                <Zap className="w-4 h-4" strokeWidth={1.5} />
                Limited Availability
              </span>

              <h2 className="text-4xl md:text-5xl lg:text-6xl font-light tracking-tight mb-8 text-foreground">
                Experience Our{" "}
                <span className="font-semibold underline-curve">Operational Takeover.</span>
              </h2>

              <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-12 leading-relaxed font-light">
                See exactly how our premium Executive Assistants execute on your systems. 
                Trial options are discussed privately during consultation.
              </p>

              <div className="grid sm:grid-cols-3 gap-8 mb-12">
                <div className="flex flex-col items-center">
                  <Clock className="w-8 h-8 text-primary/60 mb-3" strokeWidth={1.5} />
                  <span className="text-sm text-muted-foreground/70 font-light">Flexible Duration</span>
                </div>
                <div className="flex flex-col items-center">
                  <Shield className="w-8 h-8 text-primary/60 mb-3" strokeWidth={1.5} />
                  <span className="text-sm text-muted-foreground/70 font-light">Risk-Free Assessment</span>
                </div>
                <div className="flex flex-col items-center">
                  <Zap className="w-8 h-8 text-primary/60 mb-3" strokeWidth={1.5} />
                  <span className="text-sm text-muted-foreground/70 font-light">Immediate Start</span>
                </div>
              </div>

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

              <p className="text-sm text-muted-foreground/60 mt-8 font-light">
                Consultation first. Terms discussed after understanding your needs.
              </p>
              <p className="text-sm text-muted-foreground/50 mt-2 font-light italic">
                CEO video testimonials shared privately during consultation.
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};
