import { motion } from "framer-motion";
import { Check, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { trackBookingClick, trackEvent } from "@/lib/analytics";

const CALENDLY = "https://calendly.com/frustfreeopsdiscoverycall/discovery-call";
const WISE = "https://wise.com/pay/r/92T9H4qJend7XYQ";

const plans = [
  {
    name: "Starter Support",
    tagline: "Embedded execution support",
    price: "$14",
    period: "/hour",
    minimum: "Minimum 10 hrs/week",
    description:
      "An embedded operator handling inbox, calendar, and day-to-day execution.",
    features: [
      "Dedicated trained operator",
      "Inbox & calendar management",
      "Light automation support",
      "Weekly reporting cadence",
      "Slack / Teams integration",
    ],
    cta: "Book Strategy Call",
    popular: false,
    href: CALENDLY,
    type: "calendly" as const,
  },
  {
    name: "Growth Operations",
    tagline: "Full-time operational pod",
    price: "$1,200",
    period: "/month",
    minimum: "40 hrs/week dedicated",
    description:
      "A dedicated ops pod owning your entire operational backend, end-to-end.",
    features: [
      "Dedicated ops manager",
      "Operations & SOP buildout",
      "Customer support systems",
      "CRM & pipeline ownership",
      "Daily reporting + dashboards",
      "Automation integrations",
    ],
    cta: "Pay & Onboard",
    popular: true,
    href: WISE,
    type: "checkout" as const,
  },
  {
    name: "Scale Infrastructure",
    tagline: "Project execution + system builds",
    price: "$20",
    period: "/hour",
    minimum: "Project-based",
    description:
      "Custom system builds: automations, AI agents, dashboards, and rollouts.",
    features: [
      "Automation & AI system builds",
      "Workflow re-architecture",
      "Custom dashboards",
      "Senior operator-led delivery",
      "Quality guarantee on every build",
    ],
    cta: "Book Strategy Call",
    popular: false,
    href: CALENDLY,
    type: "calendly" as const,
  },
];

export const Pricing = () => {
  return (
    <section
      id="pricing"
      className="relative bg-dark-base text-white py-24 lg:py-32 border-t border-dark-hairline"
    >
      <div className="absolute inset-0 bg-radial-violet opacity-40" />
      <div className="container px-6 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-2xl mx-auto mb-16"
        >
          <span className="text-primary text-xs font-semibold tracking-[0.2em] uppercase mb-3 block">
            Engagement Tiers
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight text-white mb-4">
            Pick the level of operational ownership.
          </h2>
          <p className="text-white/60 text-lg">
            Priced by depth of integration, not by tasks. Every tier includes the
            people, systems, and automation to run it.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-3 gap-6 max-w-6xl mx-auto items-stretch">
          {plans.map((plan, i) => (
            <motion.div
              key={plan.name}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: i * 0.08 }}
              className={`relative rounded-2xl p-8 flex flex-col ${
                plan.popular
                  ? "bg-gradient-to-b from-primary/15 to-dark-card border border-primary/40 shadow-glow-violet md:scale-[1.04] z-10"
                  : "bg-dark-card border border-dark-hairline"
              }`}
            >
              {plan.popular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 bg-primary text-primary-foreground text-xs font-semibold rounded-full">
                  Most Popular
                </div>
              )}

              <div className="mb-6">
                <h3 className="text-xl font-semibold text-white">{plan.name}</h3>
                <p className="text-xs text-primary/80 mt-1">{plan.tagline}</p>
              </div>

              <div className="flex items-baseline gap-1 mb-1">
                <span className="text-4xl font-semibold text-white">{plan.price}</span>
                <span className="text-white/50">{plan.period}</span>
              </div>
              <p className="text-xs text-white/40 mb-6">{plan.minimum}</p>

              <p className="text-sm text-white/65 mb-6">{plan.description}</p>

              <ul className="space-y-3 mb-8 flex-1">
                {plan.features.map((f) => (
                  <li
                    key={f}
                    className="flex items-start gap-3 text-sm text-white/75"
                  >
                    <Check className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              <Button
                asChild
                className={`w-full ${
                  plan.popular ? "shadow-glow-violet" : ""
                }`}
                variant={plan.popular ? "default" : "outline"}
              >
                <a
                  href={plan.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    plan.type === "checkout"
                      ? trackEvent("checkout_click", {
                          plan: plan.name,
                          label: plan.cta,
                        })
                      : trackBookingClick(`pricing_${plan.name}`, plan.cta)
                  }
                >
                  {plan.cta} <ArrowRight className="w-4 h-4 ml-1" />
                </a>
              </Button>

              {plan.popular && (
                <div className="mt-4 pt-4 border-t border-white/10 space-y-3">
                  <p className="text-[11px] text-white/50 text-center">
                    After payment, book your onboarding call.
                  </p>
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="w-full bg-white/5 border-white/15 text-white hover:bg-white/10 hover:text-white"
                  >
                    <a
                      href={CALENDLY}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        trackBookingClick("pricing_onboarding", "Book Onboarding Call")
                      }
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
