import { motion } from "framer-motion";
import { Check, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { trackBookingClick, trackEvent } from "@/lib/analytics";

const plans = [
  {
    name: "Flexible VA",
    price: "$14",
    period: "/hour",
    description: "Pay only for the hours you need",
    features: [
      "Flexible scheduling",
      "Email & calendar management",
      "Data entry",
      "Minimum 10 hours/week",
      "Weekly task reporting",
      "Slack/Teams communication",
    ],
    cta: "Hire Now",
    popular: false,
    href: "https://calendly.com/frustfreeopsdiscoverycall/discovery-call",
    mobileOrder: 2,
    desktopOrder: 1,
  },
  {
    name: "Full-Time VA",
    price: "$1,200",
    period: "/month",
    description: "Dedicated 9–5 support for your business",
    features: [
      "40 hours/week dedicated assistant",
      "Email & calendar management",
      "Data entry & research",
      "Customer support handling",
      "Daily task reporting",
      "Dedicated account manager",
    ],
    cta: "Pay & Get Started",
    popular: true,
    href: "https://wise.com/pay/r/92T9H4qJend7XYQ",
    mobileOrder: 1,
    desktopOrder: 2,
  },
  {
    name: "Task-Based VA",
    price: "$20",
    period: "/hour",
    description: "For specific projects and one-off tasks",
    features: [
      "Project-based assignments",
      "Quick turnaround",
      "Fast response and fast execution",
      "No minimum commitment",
      "Pay per task completed",
      "Quality guarantee",
    ],
    cta: "Hire Now",
    popular: false,
    href: "https://calendly.com/frustfreeopsdiscoverycall/discovery-call",
    mobileOrder: 3,
    desktopOrder: 3,
  },
];

export const Pricing = () => {
  return (
    <section id="pricing" className="py-24 lg:py-32 bg-gradient-section">
      <div className="container px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center max-w-2xl mx-auto mb-16"
        >
          <span className="text-primary text-sm font-semibold tracking-wider uppercase mb-4 block">
            Pricing
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4">
            Simple, transparent pricing
          </h2>
          <p className="text-lg text-muted-foreground">
            Choose the plan that fits your needs. No hidden fees.
          </p>
        </motion.div>

        <div className="flex flex-col md:grid md:grid-cols-3 gap-8 max-w-5xl mx-auto items-center">
          {plans.map((plan, i) => (
            <motion.div
              key={plan.name}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.1 }}
              style={{ order: undefined }}
              className={`relative rounded-2xl p-8 border w-full ${
                plan.popular
                  ? "border-primary/60 bg-card shadow-[0_10px_40px_-10px_hsl(252_85%_60%/0.2)] md:scale-105 ring-1 ring-primary/20 -order-1 md:order-none"
                  : "border-border bg-card shadow-card"
              }`}
            >
              {plan.popular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 bg-primary text-primary-foreground text-xs font-semibold rounded-full">
                  Most Popular
                </div>
              )}

              <h3 className="text-xl font-semibold mb-2">{plan.name}</h3>
              <p className="text-sm text-muted-foreground mb-6">{plan.description}</p>

              <div className="flex items-baseline gap-1 mb-8">
                <span className="text-4xl font-bold">{plan.price}</span>
                <span className="text-muted-foreground">{plan.period}</span>
              </div>

              <ul className="space-y-3 mb-8">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-3 text-sm">
                    <Check className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              <Button
                asChild
                className="w-full"
                variant={plan.popular ? "default" : "outline"}
              >
                <a
                  href={plan.href}
                  target={plan.popular ? "_blank" : undefined}
                  rel={plan.popular ? "noopener noreferrer" : undefined}
                  onClick={() =>
                    plan.popular
                      ? trackEvent("checkout_click", { plan: plan.name, label: plan.cta })
                      : trackBookingClick(`pricing_${plan.name}`, plan.cta)
                  }
                >
                  {plan.cta} <ArrowRight className="w-4 h-4 ml-1" />
                </a>
              </Button>

              {plan.popular && (
                <div className="mt-4 space-y-3">
                  <p className="text-xs text-muted-foreground text-center">
                    After completing payment, please return and book your onboarding call.
                  </p>
                  <Button asChild variant="outline" className="w-full" size="sm">
                    <a
                      href="https://calendly.com/frustfreeopsdiscoverycall/discovery-call"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackBookingClick("pricing_onboarding", "Book Onboarding Call")}
                    >
                      Book Onboarding Call <ArrowRight className="w-4 h-4 ml-1" />
                    </a>
                  </Button>
                </div>
              )}
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};
