import { motion } from "framer-motion";
import { Cpu, Settings, BarChart3, UserCheck, Users, Zap } from "lucide-react";

const services = [
  {
    icon: Cpu,
    title: "AI Workflow Automation",
    description: "Custom AI systems that handle repetitive tasks, data processing, and workflow triggers automatically.",
  },
  {
    icon: Settings,
    title: "Custom Operations Systems",
    description: "End-to-end operational infrastructure designed around your business model and growth trajectory.",
  },
  {
    icon: BarChart3,
    title: "Lead & CRM Automation",
    description: "Automated lead nurture, pipeline management, and CRM workflows that never miss a follow-up.",
  },
  {
    icon: UserCheck,
    title: "Executive Support",
    description: "Dedicated operators for inbox management, scheduling, and executive-level coordination.",
  },
  {
    icon: Users,
    title: "Client Operations",
    description: "Onboarding, communication, and client success workflows managed by trained professionals.",
  },
  {
    icon: Zap,
    title: "Process Optimization",
    description: "Continuous analysis and refinement of your workflows for maximum efficiency and scalability.",
  },
];

export const Services = () => {
  return (
    <section className="py-32 lg:py-40 relative">
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-secondary/20 to-transparent" />
      
      <div className="container px-6 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8 }}
          className="text-center max-w-4xl mx-auto mb-20"
        >
          <span className="text-primary/80 text-xs font-medium tracking-[0.2em] uppercase mb-6 block">
            Our Services
          </span>
          <h2 className="text-4xl md:text-5xl lg:text-6xl font-light tracking-tight mb-8 text-foreground">
            Everything You Need to{" "}
            <span className="font-semibold underline-curve">Scale Operations.</span>
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed max-w-2xl mx-auto">
            From AI automation to human execution — we cover the full operations stack.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-px max-w-5xl mx-auto bg-border/20 rounded-2xl overflow-hidden">
          {services.map((service, index) => (
            <motion.div
              key={service.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, delay: index * 0.1 }}
              className="group p-10 bg-background hover:bg-card/50 transition-all duration-500"
            >
              <service.icon className="w-8 h-8 text-primary/60 mb-6 group-hover:text-primary transition-colors duration-500" strokeWidth={1.5} />
              <h3 className="text-xl font-light mb-3 text-foreground">{service.title}</h3>
              <p className="text-muted-foreground/80 leading-relaxed text-sm">
                {service.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};
