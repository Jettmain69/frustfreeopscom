import { motion } from "framer-motion";
import { ListChecks, PhoneCall, Rocket } from "lucide-react";

const steps = [
  {
    icon: ListChecks,
    title: "Choose a Plan",
    description: "Select the VA plan that fits your workload and budget.",
  },
  {
    icon: PhoneCall,
    title: "Book Onboarding Call",
    description: "We'll learn about your business, tools, and preferences.",
  },
  {
    icon: Rocket,
    title: "Get Your VA in 48 Hours",
    description: "Your trained assistant starts working within two days.",
  },
];

export const HowItWorks = () => {
  return (
    <section className="py-24 lg:py-32">
      <div className="container px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center max-w-2xl mx-auto mb-16"
        >
          <span className="text-primary text-sm font-semibold tracking-wider uppercase mb-4 block">
            How It Works
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4">
            Get started in 3 simple steps
          </h2>
          <p className="text-lg text-muted-foreground">
            We've made hiring a virtual assistant as easy as possible.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-3 gap-8 max-w-4xl mx-auto">
          {steps.map((step, i) => (
            <motion.div
              key={step.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.15 }}
              className="text-center p-8 rounded-2xl bg-card border border-border shadow-card"
            >
              <div className="w-14 h-14 rounded-xl bg-primary/10 flex items-center justify-center mx-auto mb-6">
                <step.icon className="w-7 h-7 text-primary" />
              </div>
              <div className="text-xs font-bold text-primary mb-2">Step {i + 1}</div>
              <h3 className="text-lg font-semibold mb-2">{step.title}</h3>
              <p className="text-sm text-muted-foreground">{step.description}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};
