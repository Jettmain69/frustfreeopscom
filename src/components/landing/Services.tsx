import { motion } from "framer-motion";
import { Mail, Calendar, FileText, Users, ClipboardList, Database, Info } from "lucide-react";

const services = [
  {
    icon: Mail,
    title: "Inbox & Communication Management",
    description: "Complete email management, priority filtering, and response drafting. We maintain your inbox at zero.",
  },
  {
    icon: Calendar,
    title: "Calendar & Scheduling",
    description: "Full calendar management, meeting coordination, travel arrangements, and time-block optimization.",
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
  {
    icon: Database,
    title: "Data & Administrative Tasks",
    description: "Data entry, CRM management, research compilation, and administrative task execution.",
  },
];

export const Services = () => {
  return (
    <section className="py-24 lg:py-32 relative bg-charcoal">
      <div className="container px-6">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-3xl mx-auto mb-12"
        >
          <span className="text-gold text-sm font-medium tracking-widest uppercase mb-4 block">
            Our Services
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-serif mb-6">
            Pure Execution.{" "}
            <span className="text-gradient-gold">No Strategy Required.</span>
          </h2>
          <p className="text-lg text-muted-foreground">
            We follow your playbook with precision. You provide the SOPs — we execute flawlessly.
          </p>
        </motion.div>

        {/* Important Note */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="max-w-4xl mx-auto mb-12"
        >
          <div className="p-6 rounded-lg bg-background border border-gold/20">
            <div className="flex items-start gap-4">
              <Info className="w-5 h-5 text-gold flex-shrink-0 mt-0.5" />
              <p className="text-sm text-muted-foreground leading-relaxed">
                <span className="text-gold font-medium">Note:</span> FrustFreeOps provides trained Executive Assistants 
                who execute your existing workflows using your SOPs. We do not build software, automations, integrations, 
                or custom systems. Our focus is on daily operational execution, inbox support, scheduling, coordination, 
                and admin support only.
              </p>
            </div>
          </div>
        </motion.div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
          {services.map((service, index) => (
            <motion.div
              key={service.title}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className="group p-8 rounded-lg bg-background border border-border hover:border-gold/40 transition-all duration-300"
            >
              <div className="w-14 h-14 rounded-lg bg-gold/10 flex items-center justify-center mb-6 group-hover:bg-gold/20 transition-colors">
                <service.icon className="w-7 h-7 text-gold" />
              </div>
              <h3 className="text-xl font-serif mb-3">{service.title}</h3>
              <p className="text-muted-foreground leading-relaxed text-sm">
                {service.description}
              </p>
            </motion.div>
          ))}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="mt-12 text-center"
        >
          <div className="p-6 rounded-lg bg-background/50 border border-border max-w-3xl mx-auto">
            <p className="text-sm text-muted-foreground leading-relaxed">
              Plans are customized based on task volume, available SOPs, and executive support needs. 
              Exact pricing is only shared during your call after we understand your requirements.
            </p>
          </div>
        </motion.div>
      </div>
    </section>
  );
};
