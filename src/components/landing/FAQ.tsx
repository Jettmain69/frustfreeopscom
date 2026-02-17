import { motion } from "framer-motion";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const faqs = [
  {
    question: "Do you replace my existing team?",
    answer: "No. We complement your team by handling operational execution and building AI systems that amplify their output. Think of us as your operations layer — not a replacement.",
  },
  {
    question: "Do you build automations and AI systems?",
    answer: "Yes. We design and build custom AI automations tailored to your specific workflows — from lead nurture and CRM automation to client onboarding and internal operations.",
  },
  {
    question: "How fast can we start?",
    answer: "After your operations audit, we can begin workflow mapping within 48 hours. Most clients have their first AI systems live within 1-2 weeks.",
  },
  {
    question: "Is this scalable?",
    answer: "Absolutely. Our AI systems scale infinitely, and we add operators as your needs grow. The infrastructure is built to handle 10x your current volume.",
  },
  {
    question: "Who manages the systems after they're built?",
    answer: "We do. Ongoing management, monitoring, and optimization are core to our service. You get full visibility and control, while we handle the day-to-day.",
  },
  {
    question: "What industries do you work with?",
    answer: "We specialize in online businesses — coaches, course creators, agencies, SaaS founders, trading brands, and digital entrepreneurs doing $20K+/month.",
  },
  {
    question: "How is this different from hiring a VA?",
    answer: "VAs execute tasks. We build entire operational systems using AI + trained operators. The result is a scalable, self-improving operations engine — not just task completion.",
  },
  {
    question: "How do you ensure confidentiality?",
    answer: "Every engagement is protected under comprehensive NDAs. We have strict data handling protocols and all operators undergo confidentiality training.",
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
        </motion.div>
      </div>
    </section>
  );
};
