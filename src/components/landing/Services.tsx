import { motion } from "framer-motion";
import { Mail, Calendar, FileText, Users, ClipboardList, Info } from "lucide-react";

const services = [
  {
    icon: Mail,
    title: "Inbox & Communication",
    description: "Complete email management, priority filtering, and response drafting.",
  },
  {
    icon: Calendar,
    title: "Calendar & Scheduling",
    description: "Meeting coordination, travel arrangements, and time-block optimization.",
  },
  {
    icon: Users,
    title: "Client Operations",
    description: "Client communication, follow-ups, and relationship management support.",
  },
  {
    icon: ClipboardList,
    title: "Project Coordination",
    description: "Task management, team coordination, and deadline tracking.",
  },
  {
    icon: FileText,
    title: "Documentation & Systems",
    description: "SOP execution, document organization, and process documentation.",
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
            Pure Execution.{" "}
            <span className="font-semibold underline-curve">No Strategy Required.</span>
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed max-w-2xl mx-auto">
            We follow your playbook with precision. You provide the SOPs — we execute flawlessly.
          </p>
        </motion.div>

        {/* Important Note */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, delay: 0.1 }}
          className="max-w-4xl mx-auto mb-16"
        >
          <div className="p-6 rounded-2xl bg-card/30 border border-border/30 backdrop-blur-sm">
            <div className="flex items-start gap-4">
              <Info className="w-5 h-5 text-primary/70 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-muted-foreground leading-relaxed">
                <span className="text-primary/80">Note:</span> We execute your workflows based on SOPs provided. 
                We do not build automations, software, or custom programming.
              </p>
            </div>
          </div>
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
