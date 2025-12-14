import { motion } from "framer-motion";
import { Info } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const faqs = [
  {
    question: "How much does it cost?",
    answer: "Our pricing is personalized based on workflow complexity and operator involvement. We only share pricing on a call once we understand your operational needs.",
  },
  {
    question: "How is FrustFreeOps different from a regular VA service?",
    answer: "We're not selling hours or administrative help. We deploy trained operators who integrate into your business as an extension of your team. Our operators are pre-trained, come with backup coverage, and are focused purely on execution — not strategy. Think of us as your operations department, not an outsourced assistant.",
  },
  {
    question: "Do you build systems or automations?",
    answer: "No. We don't create software or automation systems. We only execute tasks based on your SOPs. If you need automations, we recommend external automation experts and developers.",
  },
  {
    question: "What if my operator isn't a good fit?",
    answer: "We offer a replacement guarantee. If you're not satisfied with your assigned operator for any reason, we'll deploy a replacement quickly. Your operations continue uninterrupted while we make the switch.",
  },
  {
    question: "Do you handle technical tasks or automation?",
    answer: "No. We focus exclusively on operational execution — inbox management, scheduling, client operations, documentation, and administrative tasks. We don't provide technical automation, coding, or strategic consulting. We execute your existing systems with precision.",
  },
  {
    question: "How do you ensure confidentiality?",
    answer: "All operators sign comprehensive NDAs before accessing any client systems. We have strict data handling protocols, and operators are trained on confidentiality best practices. Your business information, client data, and processes remain completely private.",
  },
  {
    question: "What happens if my operator is unavailable?",
    answer: "Every engagement includes a trained backup VA who is familiar with your systems and processes. If your primary operator is unavailable due to illness, vacation, or any other reason, your backup seamlessly maintains operations. There's no disruption to your workflow.",
  },
  {
    question: "How quickly can you start?",
    answer: "After your discovery call, we typically match you with an operator quickly. The onboarding process takes a few days depending on the complexity of your systems. Most clients are in full execution mode within one week of their initial call.",
  },
  {
    question: "Why is onboarding limited?",
    answer: "Quality over quantity. We maintain strict capacity limits to ensure every client receives exceptional service. Our operators are not stretched thin across dozens of clients. This exclusivity means better attention, faster response times, and more reliable execution.",
  },
];

export const FAQ = () => {
  return (
    <section className="py-24 lg:py-32 relative">
      <div className="container px-6">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-3xl mx-auto mb-16"
        >
          <span className="text-primary text-sm font-medium tracking-wide uppercase mb-4 block">
            Questions Answered
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight mb-6 text-foreground">
            Common{" "}
            <span className="text-gradient-blue italic">Questions</span>
          </h2>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="max-w-3xl mx-auto"
        >
          <Accordion type="single" collapsible className="space-y-4">
            {faqs.map((faq, index) => (
              <AccordionItem
                key={index}
                value={`item-${index}`}
                className="border border-border/50 rounded-xl px-6 bg-card/50 backdrop-blur-sm data-[state=open]:border-primary/30 data-[state=open]:shadow-card-hover transition-all duration-300"
              >
                <AccordionTrigger className="text-left font-medium text-lg hover:no-underline hover:text-primary py-6 text-foreground">
                  {faq.question}
                </AccordionTrigger>
                <AccordionContent className="text-muted-foreground leading-relaxed pb-6">
                  {faq.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>

          {/* Disclaimer */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="mt-12"
          >
            <div className="p-6 rounded-xl bg-card/50 border border-border/50 backdrop-blur-sm">
              <div className="flex items-start gap-4">
                <Info className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
                <p className="text-sm text-muted-foreground leading-relaxed">
                  <span className="text-primary font-medium">Note:</span> FrustFreeOps provides trained Executive Assistants 
                  who execute your existing workflows using your SOPs. We do not build software, automations, integrations, 
                  or custom systems. Our focus is on daily operational execution, inbox support, scheduling, coordination, 
                  and admin support only.
                </p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
};