import { motion } from "framer-motion";
import { Zap, Star, Crown } from "lucide-react";

const tiers = [
  {
    icon: Zap,
    name: "Live Execution Trial",
    price: "$900",
    period: "2 weeks",
    description: "Experience our operators in action before committing. Risk-free assessment of our capabilities.",
    features: [
      "2 weeks of full execution",
      "Dedicated trial operator",
      "Performance review included",
      "Seamless transition if you continue",
    ],
    highlight: false,
  },
  {
    icon: Star,
    name: "Full-time Operator",
    price: "$4,000",
    period: "per month",
    description: "Your dedicated operations partner. 160 hours monthly of focused execution on your systems.",
    features: [
      "160 hours/month dedicated support",
      "One primary operator assigned",
      "Backup VA included",
      "48-hour replacement guarantee",
      "Weekly performance reports",
    ],
    highlight: true,
  },
  {
    icon: Crown,
    name: "Scale Operator",
    price: "$6,800",
    period: "per month",
    description: "For founders with complex operations requiring enhanced capacity and priority support.",
    features: [
      "Extended operational hours",
      "Senior operator assignment",
      "Priority escalation handling",
      "Multiple backup coverage",
      "Monthly strategy review calls",
      "White-glove onboarding",
    ],
    highlight: false,
  },
];

export const Pricing = () => {
  return (
    <section className="py-24 lg:py-32 relative bg-charcoal">
      <div className="container px-6">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-3xl mx-auto mb-16"
        >
          <span className="text-gold text-sm font-medium tracking-widest uppercase mb-4 block">
            Investment Tiers
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-serif mb-6">
            Structured for{" "}
            <span className="text-gradient-gold">Serious Partners</span>
          </h2>
          <p className="text-lg text-muted-foreground">
            We don't sell hours. We deliver outcomes through dedicated operational capacity.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-3 gap-6 max-w-6xl mx-auto">
          {tiers.map((tier, index) => (
            <motion.div
              key={tier.name}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className={`relative p-8 rounded-lg border transition-all duration-300 ${
                tier.highlight
                  ? "bg-background border-gold shadow-gold"
                  : "bg-background/50 border-border hover:border-gold/30"
              }`}
            >
              {tier.highlight && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="px-4 py-1 bg-gradient-gold text-primary-foreground text-xs font-medium rounded-full">
                    Most Popular
                  </span>
                </div>
              )}

              <div className="w-12 h-12 rounded-lg bg-gold/10 flex items-center justify-center mb-6">
                <tier.icon className="w-6 h-6 text-gold" />
              </div>

              <h3 className="text-xl font-serif mb-2">{tier.name}</h3>
              
              <div className="mb-4">
                <span className="text-4xl font-serif text-gradient-gold">{tier.price}</span>
                <span className="text-muted-foreground text-sm ml-2">{tier.period}</span>
              </div>

              <p className="text-muted-foreground text-sm mb-6 leading-relaxed">
                {tier.description}
              </p>

              <ul className="space-y-3">
                {tier.features.map((feature, featureIndex) => (
                  <li key={featureIndex} className="flex items-start gap-3 text-sm">
                    <div className="w-1.5 h-1.5 rounded-full bg-gold mt-2 flex-shrink-0" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </motion.div>
          ))}
        </div>

        <motion.p
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="text-center text-sm text-muted-foreground mt-12"
        >
          Pricing is by request. Book a call to discuss your specific operational needs.
        </motion.p>
      </div>
    </section>
  );
};
