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
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-3xl mx-auto mb-16"
        >
          <span className="text-gold text-sm font-medium tracking-widest uppercase mb-4 block">
            Our Partners
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-serif mb-6">
            Trusted By{" "}
            <span className="text-gradient-gold">Growing Online Brands</span>
          </h2>
          <p className="text-lg text-muted-foreground">
            Trusted by fast-growing online businesses and digital founders.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="max-w-4xl mx-auto"
        >
          <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
            {trustBrands.map((brand, index) => (
              <motion.div
                key={brand.label}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: index * 0.1 }}
                className="flex flex-col items-center p-8 rounded-lg bg-gradient-card border border-border"
              >
                <brand.icon className="w-10 h-10 text-muted-foreground/50 mb-4" strokeWidth={1.5} />
                <span className="text-sm text-muted-foreground">{brand.label}</span>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
};
