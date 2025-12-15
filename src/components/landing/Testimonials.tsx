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
            Our Partners
          </span>
          <h2 className="text-4xl md:text-5xl lg:text-6xl font-light tracking-tight mb-8 text-foreground">
            Trusted By{" "}
            <span className="font-semibold underline-curve">Growing Online Brands.</span>
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed">
            Trusted by fast-growing online businesses and digital founders.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="max-w-4xl mx-auto"
        >
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {trustBrands.map((brand, index) => (
              <motion.div
                key={brand.label}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: index * 0.1 }}
                className="group flex flex-col items-center p-10 rounded-2xl bg-card/30 border border-border/30 hover:border-primary/30 transition-all duration-500"
              >
                <brand.icon className="w-10 h-10 text-muted-foreground/30 mb-4 group-hover:text-primary/50 transition-colors duration-500" strokeWidth={1} />
                <span className="text-sm text-muted-foreground/70 font-light">{brand.label}</span>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
};
