import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ArrowRight, Users } from "lucide-react";
import { Hero3DBackground } from "./Hero3DBackground";

const CALENDLY_URL = "https://calendly.com/frustfreeopsdiscoverycall/discovery-call";

export const Hero = () => {
  return (
    <section className="relative min-h-screen flex items-center justify-center overflow-hidden">
      {/* Subtle gradient background */}
      <div className="absolute inset-0 bg-gradient-dark" />
      
      {/* 3D Animated Background */}
      <Hero3DBackground />
      
      {/* Subtle radial glow */}
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[600px] bg-primary/5 rounded-full blur-3xl" />

      <div className="container relative z-10 px-6 py-24 lg:py-32">
        <div className="max-w-4xl mx-auto text-center">
          {/* Exclusive badge */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="inline-flex items-center gap-2 px-4 py-2 mb-8 rounded-full border border-border bg-secondary/50 backdrop-blur-sm"
          >
            <span className="text-sm text-muted-foreground">
              Private Access Only — Consultation Required
            </span>
          </motion.div>

          {/* Main headline */}
          <motion.h1
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-4xl md:text-5xl lg:text-[64px] font-semibold leading-[1.1] tracking-tight mb-6 text-foreground"
          >
            Stop Managing.{" "}
            <span className="text-gradient-blue">Start Scaling.</span>
          </motion.h1>

          {/* Subheadline */}
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mb-10 leading-relaxed"
          >
            We deploy premium Executive Assistants who take over your daily execution entirely. 
            Built for founders who refuse to be the bottleneck.
          </motion.p>

          {/* Limited onboarding badge */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="inline-flex items-center gap-2 px-4 py-2 mb-8 rounded-full bg-primary/10 border border-primary/20"
          >
            <Users className="w-4 h-4 text-primary" />
            <span className="text-sm text-primary font-medium">
              Limited onboarding: 5 clients per month
            </span>
          </motion.div>

          {/* CTA buttons */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.4 }}
            className="flex flex-col sm:flex-row items-center justify-center gap-4"
          >
            <a 
              href={CALENDLY_URL} 
              target="_blank" 
              rel="noopener noreferrer"
              className="group relative"
            >
              {/* Animated border glow */}
              <div className="absolute -inset-[1px] rounded-xl overflow-hidden">
                <div className="absolute inset-0 animate-border-spin-linear">
                  <div className="absolute inset-0 bg-[conic-gradient(from_0deg,transparent_0deg,transparent_80deg,rgba(255,255,255,0.6)_90deg,rgba(255,255,255,0.8)_100deg,rgba(255,255,255,0.6)_110deg,transparent_120deg,transparent_360deg)]" />
                </div>
              </div>
              <div className="absolute inset-0 rounded-xl bg-background" />
              <div className="relative flex items-center gap-2 px-8 py-4 bg-secondary/80 rounded-xl border border-border/50 text-foreground font-medium transition-all duration-300 group-hover:bg-secondary group-hover:shadow-[0_0_30px_rgba(255,255,255,0.15)]">
                Book A Free Call
                <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1" />
              </div>
            </a>
          </motion.div>

          {/* Trust indicator */}
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.6 }}
            className="mt-16 text-sm text-muted-foreground"
          >
            Trusted by coaches, course creators, and agency founders scaling their operations
          </motion.p>
        </div>
      </div>
    </section>
  );
};