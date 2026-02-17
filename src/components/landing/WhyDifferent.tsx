import { motion } from "framer-motion";
import { Cpu, Users, Shield, Settings, HeartHandshake, Sparkles } from "lucide-react";

const advantages = [
  {
    icon: Cpu,
    title: "AI + Human Hybrid Model",
    description: "The power of AI automation backed by elite human operators for tasks that need judgment.",
  },
  {
    icon: Users,
    title: "Dedicated Ops & Automation Team",
    description: "You get a focused team combining automation engineers and trained operators aligned to your workflows. Behind every system is a team ensuring performance, reliability, and continuous improvement.",
  },
  {
    icon: Shield,
    title: "NDA Protected",
    description: "Every engagement is fully confidential. Comprehensive NDAs and strict data protocols.",
  },
  {
    icon: Settings,
    title: "Custom Systems",
    description: "No templates. Every automation and system is built specifically for your workflows.",
  },
  {
    icon: HeartHandshake,
    title: "White-Glove Support",
    description: "High-touch partnership. We're not a vendor — we're an extension of your team.",
  },
  {
    icon: Sparkles,
    title: "Continuous Improvement",
    description: "We don't just build and leave. Your systems are continuously refined for peak performance.",
  },
];

export const WhyDifferent = () => {
  return (
    <section className="py-32 lg:py-40 relative">
      <div className="container px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8 }}
          className="text-center max-w-4xl mx-auto mb-20"
        >
          <span className="text-primary/80 text-xs font-medium tracking-[0.2em] uppercase mb-6 block">
            Why FrustFreeOps
          </span>
          <h2 className="text-4xl md:text-5xl lg:text-6xl font-light tracking-tight text-foreground">
            Not an Agency.{" "}
            <span className="font-semibold underline-curve">Your Operations Partner.</span>
          </h2>
        </motion.div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl mx-auto">
          {advantages.map((item, index) => (
            <motion.div
              key={item.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, delay: index * 0.1 }}
              className="group text-center p-10 rounded-2xl bg-card/30 border border-border/30 hover:border-primary/30 transition-all duration-500"
            >
              <div className="w-14 h-14 rounded-xl bg-primary/10 flex items-center justify-center mx-auto mb-6 group-hover:bg-primary/20 transition-all duration-500">
                <item.icon className="w-7 h-7 text-primary/70" strokeWidth={1.5} />
              </div>
              <h3 className="text-lg font-light mb-3 text-foreground">{item.title}</h3>
              <p className="text-sm text-muted-foreground/80 leading-relaxed">
                {item.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};
