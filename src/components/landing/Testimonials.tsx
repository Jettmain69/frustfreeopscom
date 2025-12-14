import { motion } from "framer-motion";
import { Building2, Briefcase, TrendingUp, Users, Target, Award } from "lucide-react";

const trustBrands = [
  { icon: Building2, label: "Digital Agency" },
  { icon: Briefcase, label: "Course Creator" },
  { icon: TrendingUp, label: "Trading Brand" },
  { icon: Users, label: "Coaching Business" },
  { icon: Target, label: "SMMA Founder" },
  { icon: Award, label: "Info Product" },
];

export const Testimonials = () => {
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
            Our Partners
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight mb-6 text-foreground">
            Trusted By{" "}
            <span className="text-gradient-blue italic">Growing Online Brands</span>
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed">
            Trusted by fast-growing online businesses and digital founders.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="max-w-4xl mx-auto"
        >
          <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
            {trustBrands.map((brand, index) => (
              <motion.div
                key={brand.label}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: index * 0.1 }}
                className="group flex flex-col items-center p-8 rounded-2xl bg-gradient-card border border-border/50 hover:border-primary/30 hover:shadow-card-hover transition-all duration-300"
              >
                <brand.icon className="w-10 h-10 text-muted-foreground/50 mb-4 group-hover:text-primary/50 transition-colors" strokeWidth={1.5} />
                <span className="text-sm text-muted-foreground">{brand.label}</span>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
};