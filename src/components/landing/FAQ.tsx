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
    answer: "We offer tiered engagement levels based on scope and complexity. Most partners start with a smaller execution scope to prove fit, then scale as trust builds. Exact pricing is shared privately during your operations audit call.",
  },
  {
    question: "How is FrustFreeOps different from a regular VA service?",
    answer: "We deploy trained operators who integrate into your business as an extension of your team. Our operators come with backup coverage and focus purely on execution.",
  },
  {
    question: "Do you build systems or automations?",
    answer: "No. We execute tasks based on your SOPs. If you need automations, we recommend external experts.",
  },
  {
    question: "What if my operator isn't a good fit?",
    answer: "We offer a replacement guarantee. We'll deploy a replacement quickly while your operations continue uninterrupted.",
  },
  {
    question: "Do you handle technical tasks?",
    answer: "No. We focus exclusively on operational execution — inbox, scheduling, client ops, documentation, and admin tasks.",
  },
  {
    question: "How do you ensure confidentiality?",
    answer: "All operators sign comprehensive NDAs. We have strict data handling protocols and confidentiality training.",
  },
  {
    question: "What happens if my operator is unavailable?",
    answer: "Every engagement includes a trained backup VA familiar with your systems. There's no disruption to your workflow.",
  },
  {
    question: "How quickly can you start?",
    answer: "After discovery call, we match you with an operator quickly. Most clients are in full execution mode within one week.",
  },
  {
    question: "Why is onboarding limited?",
    answer: "Quality over quantity. We maintain strict capacity limits to ensure exceptional service and reliable execution.",
  },
];

export const FAQ = () => {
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
            Questions Answered
          </span>
          <h2 className="text-4xl md:text-5xl lg:text-6xl font-light tracking-tight text-foreground">
            Common{" "}
            <span className="font-semibold underline-curve">Questions.</span>
          </h2>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="max-w-3xl mx-auto"
        >
          <Accordion type="single" collapsible className="space-y-3">
            {faqs.map((faq, index) => (
              <AccordionItem
                key={index}
                value={`item-${index}`}
                className="border border-border/30 rounded-xl px-6 bg-card/30 backdrop-blur-sm data-[state=open]:border-primary/30 transition-all duration-500"
              >
                <AccordionTrigger className="text-left font-light text-lg hover:no-underline hover:text-primary/80 py-6 text-foreground/90">
                  {faq.question}
                </AccordionTrigger>
                <AccordionContent className="text-muted-foreground/80 leading-relaxed pb-6 font-light">
                  {faq.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.3 }}
            className="mt-16"
          >
            <div className="p-6 rounded-xl bg-card/30 border border-border/30 backdrop-blur-sm">
              <div className="flex items-start gap-4">
                <Info className="w-5 h-5 text-primary/60 flex-shrink-0 mt-0.5" strokeWidth={1.5} />
                <p className="text-sm text-muted-foreground/70 leading-relaxed font-light">
                  <span className="text-primary/80">Note:</span> FrustFreeOps provides trained Executive Assistants 
                  who execute your existing workflows. We do not build software, automations, or custom systems.
                </p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
};
