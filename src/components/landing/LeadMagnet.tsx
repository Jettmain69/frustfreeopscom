import { motion } from "framer-motion";
import { ClipboardCheck, Sparkles } from "lucide-react";
import { EmailCaptureForm } from "@/components/EmailCaptureForm";

export const LeadMagnet = () => {
  return (
    <section className="py-24 lg:py-32 relative bg-dark-base text-white overflow-hidden">
      <div className="absolute inset-0 bg-radial-violet opacity-40" />
      <div className="container px-6 relative z-10">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-2 gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-medium mb-6">
              <Sparkles className="w-3.5 h-3.5" />
              Free Founder Resource
            </div>
            <h2 className="text-4xl md:text-5xl font-semibold tracking-tight mb-6 text-white">
              Get The{" "}
              <span className="text-gradient-purple">
                Founder Operations Audit Checklist
              </span>
            </h2>
            <p className="text-lg text-white/65 leading-relaxed mb-8">
              Discover the operational bottlenecks slowing down your business
              and learn how to build systems, automation, and workflows that
              help you scale efficiently.
            </p>
            <ul className="space-y-3">
              {[
                "Spot the hidden bottlenecks costing you hours every week",
                "Identify the workflows ready for automation & AI",
                "A clear framework for delegating ops with confidence",
              ].map((item) => (
                <li key={item} className="flex items-start gap-3 text-white/75">
                  <ClipboardCheck className="w-5 h-5 text-primary mt-0.5 flex-shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="relative"
          >
            <div className="absolute -inset-px rounded-2xl bg-gradient-to-br from-primary/40 via-white/10 to-transparent opacity-60 blur-sm" />
            <div className="relative rounded-2xl bg-[hsl(252_45%_10%)]/90 border border-white/10 p-8 backdrop-blur-xl">
              <h3 className="text-xl font-semibold mb-1.5 text-white">
                Send Me The Checklist
              </h3>
              <p className="text-sm text-white/55 mb-6">
                Delivered to your inbox in seconds.
              </p>
              <EmailCaptureForm
                source="homepage_lead_magnet"
                buttonLabel="Send Me The Checklist"
              />
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};
