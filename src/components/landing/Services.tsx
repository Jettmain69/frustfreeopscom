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
    <section className="py-24 lg:py-32 relative bg-muted/30">
      <div className="container px-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-3xl mx-auto mb-12"
        >
          <span className="text-primary text-sm font-semibold tracking-wide uppercase mb-4 block">
            Our Services
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-6 text-foreground">
            Pure Execution.{" "}
            <span className="text-gradient-primary">No Strategy Required.</span>
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed">
            We follow your playbook with precision. You provide the SOPs — we execute flawlessly.
          </p>
        </motion.div>

        {/* Important Note */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.08 }}
          className="max-w-4xl mx-auto mb-12"
        >
          <div className="p-6 rounded-lg bg-card shadow-card">
            <div className="flex items-start gap-4">
              <Info className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
              <p className="text-sm text-muted-foreground leading-relaxed">
                <span className="text-primary font-semibold">Note:</span> We execute your workflows based on SOPs provided. 
                We do not build automations, software, technical setups, or custom programming.
              </p>
            </div>
          </div>
        </motion.div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
          {services.map((service, index) => (
            <motion.div
              key={service.title}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: index * 0.08 }}
              className="group p-8 rounded-lg bg-card shadow-card hover:shadow-card-hover transition-all duration-300"
            >
              <div className="w-14 h-14 rounded-lg bg-primary/10 flex items-center justify-center mb-6 group-hover:bg-primary/15 transition-colors">
                <service.icon className="w-7 h-7 text-primary" />
              </div>
              <h3 className="text-xl font-bold mb-3 text-foreground">{service.title}</h3>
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