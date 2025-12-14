import { motion } from "framer-motion";
import { Mail, Calendar, FileText, Users, ClipboardList, Info } from "lucide-react";

const services = [
  {
    icon: Mail,
    title: "Inbox & Communication Management",
    description: "Complete email management, priority filtering, and response drafting. We maintain your inbox at zero.",
  },
  {
    icon: Calendar,
    title: "Calendar & Scheduling",
    description: "Meeting coordination, travel arrangements, and time-block optimization based on your preferences.",
  },
  {
    icon: Users,
    title: "Client Operations",
    description: "Client communication, follow-ups, and relationship management support.",
  },
  {
    icon: ClipboardList,
    title: "Project Coordination",
    description: "Task management, team coordination, deadline tracking, and project status reporting.",
  },
  {
    icon: FileText,
    title: "Documentation & Systems",
    description: "SOP execution, document organization, report generation, and process documentation.",
  },
];

export const Services = () => {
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
          className="text-center max-w-3xl mx-auto mb-12"
        >
          <span className="text-primary text-sm font-medium tracking-wide uppercase mb-4 block">
            Our Services
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight mb-6 text-foreground">
            Pure Execution.{" "}
            <span className="text-gradient-blue">No Strategy Required.</span>
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed">
            We follow your playbook with precision. You provide the SOPs — we execute flawlessly.
          </p>
        </motion.div>

        {/* Important Note */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="max-w-4xl mx-auto mb-12"
        >
          <div className="p-6 rounded-xl bg-card/50 border border-border/50 backdrop-blur-sm">
            <div className="flex items-start gap-4">
              <Info className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
              <p className="text-sm text-muted-foreground leading-relaxed">
                <span className="text-primary font-medium">Note:</span> We execute your workflows based on SOPs provided. 
                We do not build automations, software, technical setups, or custom programming.
              </p>
            </div>
          </div>
        </motion.div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
          {services.map((service, index) => (
            <motion.div
              key={service.title}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: index * 0.1 }}
              className="group p-8 rounded-2xl bg-gradient-card border border-border/50 hover:border-primary/30 hover:shadow-card-hover transition-all duration-300"
            >
              <div className="w-14 h-14 rounded-xl bg-primary/10 flex items-center justify-center mb-6 group-hover:glow-blue transition-all duration-300">
                <service.icon className="w-7 h-7 text-primary" />
              </div>
              <h3 className="text-xl font-semibold mb-3 text-foreground">{service.title}</h3>
              <p className="text-muted-foreground leading-relaxed text-sm">
                {service.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};