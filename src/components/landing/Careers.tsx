import { motion } from "framer-motion";
import { Briefcase, ArrowRight } from "lucide-react";

export const Careers = () => {
  return (
    <section className="py-24 lg:py-32 relative border-t border-border/30">
      <div className="container px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8 }}
          className="max-w-3xl mx-auto text-center"
        >
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-primary/20 bg-primary/5 mb-8">
            <Briefcase className="w-4 h-4 text-primary" strokeWidth={1.5} />
            <span className="text-sm text-primary font-light">Career Opportunities</span>
          </div>

          <h2 className="text-3xl md:text-4xl lg:text-5xl font-light tracking-tight mb-6 text-foreground">
            Grow Your Career{" "}
            <span className="font-semibold underline-curve">With Us</span>
          </h2>

          <p className="text-lg text-muted-foreground mb-10 leading-relaxed font-light max-w-2xl mx-auto">
            We're always looking for sharp, reliable virtual assistants and operators who want to
            work with premium clients and grow within a structured, high-performance environment.
          </p>

          <a
            href="https://docs.google.com/forms/d/e/1FAIpQLScZjVZxeE1ebdR9fxalvFKvVeiKJgmdQWSgd4tOxR0Q_WWdwg/viewform?usp=publish-editor"
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex items-center gap-3 px-8 py-4 rounded-xl border border-primary/30 text-primary hover:bg-primary/10 transition-all duration-300 font-medium"
          >
            <span>Apply Now — reach@frustfreeops.com</span>
            <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1" />
          </a>
        </motion.div>
      </div>
    </section>
  );
};
