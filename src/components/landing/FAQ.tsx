import { motion } from "framer-motion";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const faqs = [
  {
    question: "Do you build custom automation systems?",
    answer: "Yes. We design and deploy tailored automation systems aligned to your workflows — from CRM automation and lead routing to client onboarding and internal operations.",
  },
  {
    question: "What if automation cannot handle everything?",
    answer: "Our trained operators manage exceptions and ensure smooth execution. The hybrid model combines AI precision with human judgment for tasks that require it.",
  },
  {
    question: "Is this cheaper than hiring internally?",
    answer: "In most cases, yes — clients reduce staffing costs while increasing output. You get a full operations team and AI systems without the overhead of hiring, training, and managing.",
  },
  {
    question: "Who manages the systems long-term?",
    answer: "We handle maintenance, optimization, and ongoing improvements. You get full visibility and control while we manage the day-to-day execution.",
  },
  {
    question: "Do you replace my existing team?",
    answer: "No. We complement your team by handling operational execution and building AI systems that amplify their output. Think of us as your operations layer — not a replacement.",
  },
  {
    question: "How fast can we start?",
    answer: "After your operations audit, we can begin workflow design within 48 hours. Most clients have their first automation systems live within 1-2 weeks.",
  },
  {
    question: "Is this scalable?",
    answer: "Absolutely. Our AI systems scale infinitely, and we add operators as your needs grow. The infrastructure is built to handle 10x your current volume.",
  },
  {
    question: "What industries do you work with?",
    answer: "We specialize in online businesses — coaches, course creators, agencies, SaaS founders, trading brands, and digital entrepreneurs doing $20K+/month.",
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
