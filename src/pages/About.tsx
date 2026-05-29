import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Workflow,
  Cog,
  Zap,
  CheckCircle2,
  Target,
  Compass,
  Sparkles,
  BadgeCheck,
} from "lucide-react";
import { Header } from "@/components/landing/Header";
import { Footer } from "@/components/landing/Footer";
import { FounderTestimonial } from "@/components/landing/FounderTestimonial";
import { EmailCaptureForm } from "@/components/EmailCaptureForm";
import { SEO } from "@/components/SEO";
import { trackBookingClick } from "@/lib/analytics";
import founderImage from "@/assets/founder-sukesh.jpg";

const CALENDLY_URL = "https://calendly.com/talawarsukesh/30min";

const capabilities = [
  "Operations Management",
  "Executive Support",
  "Process Documentation",
  "Workflow Optimization",
  "Business Automation",
  "AI Solutions",
];

const principles = [
  {
    icon: Workflow,
    title: "Systems Over Chaos",
    desc: "Clear systems create consistency, accountability, and scalability.",
  },
  {
    icon: Cog,
    title: "Automation Where It Makes Sense",
    desc: "Repetitive work should be handled by systems whenever possible.",
  },
  {
    icon: Zap,
    title: "Execution Matters",
    desc: "Ideas are important, but execution is what drives results.",
  },
];

const fadeUp = {
  initial: { opacity: 0, y: 16 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { duration: 0.6 },
};

const About = () => {
  return (
    <div className="min-h-screen bg-dark-base text-white">
      <SEO
        title="About FrustFreeOps — Operations, Automation & AI Infrastructure"
        description="FrustFreeOps helps online businesses remove operational chaos through better operations, smarter systems, and AI-powered automation."
        path="/about"
        
      />
      <Header />

      {/* HERO */}
      <section className="relative pt-32 pb-24 lg:pt-40 lg:pb-32 overflow-hidden border-b border-dark-hairline">
        <div className="absolute inset-0 bg-radial-violet opacity-60 pointer-events-none" />
        <div className="absolute inset-0 bg-grid-dark opacity-[0.15] pointer-events-none" />

        <div className="container px-6 relative z-10 max-w-4xl">
          <motion.div
            {...fadeUp}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.04] border border-white/10 text-xs text-white/70 mb-6"
          >
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            About FrustFreeOps
          </motion.div>

          <motion.h1
            {...fadeUp}
            transition={{ duration: 0.6, delay: 0.05 }}
            className="text-5xl md:text-6xl lg:text-7xl font-semibold tracking-tight leading-[1.05] text-white mb-8"
          >
            Built To Remove{" "}
            <span className="text-gradient-purple">Operational Chaos</span>
          </motion.h1>

          <motion.div
            {...fadeUp}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="space-y-5 text-lg text-white/70 leading-relaxed max-w-3xl"
          >
            <p>
              At FrustFreeOps, we believe founders should spend their time growing
              their business — not getting buried in day-to-day operations.
            </p>
            <p>
              As businesses grow, so do the moving parts. Customer support, team
              coordination, onboarding, workflows, follow-ups, reporting, systems,
              and processes all demand attention. Without the right structure,
              growth often creates more complexity instead of more freedom.
            </p>
            <p className="text-white/85">That's where we come in.</p>
          </motion.div>

          <motion.div
            {...fadeUp}
            transition={{ duration: 0.6, delay: 0.15 }}
            className="mt-10 p-6 lg:p-8 rounded-2xl bg-white/[0.03] border border-white/10 backdrop-blur-sm max-w-3xl"
          >
            <div className="text-xs uppercase tracking-wider text-primary/80 mb-3">
              Our Mission
            </div>
            <p className="text-xl md:text-2xl font-medium text-white leading-snug">
              "Help businesses scale through better operations, smarter systems,
              and AI-powered automation."
            </p>
          </motion.div>
        </div>
      </section>

      {/* WHY FRUSTFREEOPS EXISTS */}
      <section className="py-24 lg:py-32 relative border-b border-dark-hairline">
        <div className="container px-6 max-w-5xl">
          <motion.div {...fadeUp} className="mb-12">
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-wider text-primary/80 mb-4">
              <Target className="w-3.5 h-3.5" />
              Why We Exist
            </div>
            <h2 className="text-4xl md:text-5xl font-semibold tracking-tight text-white mb-6">
              Why FrustFreeOps Exists
            </h2>
          </motion.div>

          <div className="grid lg:grid-cols-5 gap-10 lg:gap-16">
            <motion.div
              {...fadeUp}
              transition={{ duration: 0.6, delay: 0.05 }}
              className="lg:col-span-3 space-y-5 text-lg text-white/70 leading-relaxed"
            >
              <p>
                FrustFreeOps was built from real operational experience working
                alongside founders and supporting the backend operations of
                growing online businesses.
              </p>
              <p>
                Through managing workflows, customer support operations,
                onboarding systems, executive support, team coordination, and
                business processes, we saw firsthand how operational
                inefficiencies can slow growth.
              </p>
              <p className="text-white/85">
                We also saw how powerful the right systems, automations, and
                processes can be.
              </p>
            </motion.div>

            <motion.div
              {...fadeUp}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="lg:col-span-2"
            >
              <div className="p-6 lg:p-7 rounded-2xl bg-dark-card border border-white/10 shadow-glow-violet">
                <div className="text-sm font-medium text-white mb-4">
                  Today, FrustFreeOps combines:
                </div>
                <ul className="space-y-3">
                  {capabilities.map((c, i) => (
                    <motion.li
                      key={c}
                      initial={{ opacity: 0, x: -8 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.4, delay: 0.05 * i }}
                      className="flex items-center gap-3 text-white/85 text-sm"
                    >
                      <CheckCircle2 className="w-4 h-4 text-primary flex-shrink-0" />
                      {c}
                    </motion.li>
                  ))}
                </ul>
                <div className="mt-5 pt-5 border-t border-white/10 text-xs text-white/55">
                  …into scalable operational infrastructure.
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* OUR VISION */}
      <section className="py-24 lg:py-32 relative border-b border-dark-hairline overflow-hidden">
        <div className="absolute inset-0 bg-radial-violet opacity-40 pointer-events-none" />
        <div className="container px-6 relative z-10 max-w-4xl">
          <motion.div {...fadeUp}>
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-wider text-primary/80 mb-4">
              <Compass className="w-3.5 h-3.5" />
              Our Vision
            </div>
            <h2 className="text-4xl md:text-5xl font-semibold tracking-tight text-white mb-8">
              A future where founders aren't trapped by{" "}
              <span className="text-gradient-purple">operational bottlenecks.</span>
            </h2>
          </motion.div>

          <motion.div
            {...fadeUp}
            transition={{ duration: 0.6, delay: 0.05 }}
            className="space-y-5 text-lg text-white/70 leading-relaxed"
          >
            <p>
              A business should not depend on the founder being involved in
              every task, every follow-up, or every process.
            </p>
            <p>
              Our goal is to help businesses create systems that run
              efficiently, teams that operate effectively, and workflows that
              scale sustainably.
            </p>
            <p className="text-white/90 text-xl font-medium">
              Because growth should create more freedom, not more chaos.
            </p>
          </motion.div>
        </div>
      </section>

      {/* CORE PRINCIPLES */}
      <section className="py-24 lg:py-32 border-b border-dark-hairline">
        <div className="container px-6 max-w-6xl">
          <motion.div {...fadeUp} className="text-center max-w-2xl mx-auto mb-16">
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-wider text-primary/80 mb-4">
              <Sparkles className="w-3.5 h-3.5" />
              Our Principles
            </div>
            <h2 className="text-4xl md:text-5xl font-semibold tracking-tight text-white mb-4">
              How We Think
            </h2>
            <p className="text-white/65 text-lg">
              The operating principles behind every system we build.
            </p>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-6">
            {principles.map((p, i) => (
              <motion.div
                key={p.title}
                initial={{ opacity: 0, y: 15 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: 0.1 * i }}
                className="group relative p-8 rounded-2xl bg-dark-card border border-white/10 hover:border-primary/40 transition-all duration-500 hover:-translate-y-1"
              >
                <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-primary/0 via-primary/0 to-primary/10 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
                <div className="relative">
                  <div className="w-12 h-12 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center mb-6">
                    <p.icon className="w-5 h-5 text-primary" strokeWidth={1.75} />
                  </div>
                  <div className="text-xs uppercase tracking-wider text-primary/70 mb-2">
                    0{i + 1}
                  </div>
                  <h3 className="text-xl font-semibold text-white mb-3">
                    {p.title}
                  </h3>
                  <p className="text-white/65 text-sm leading-relaxed">{p.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* FOUNDER */}
      <section className="py-24 lg:py-32 border-b border-dark-hairline relative overflow-hidden">
        <div className="absolute inset-0 bg-grid-dark opacity-[0.12] pointer-events-none" />
        <div className="container px-6 relative z-10 max-w-6xl">
          <motion.div {...fadeUp} className="text-center mb-16">
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-wider text-primary/80 mb-4">
              <BadgeCheck className="w-3.5 h-3.5" />
              Leadership
            </div>
            <h2 className="text-4xl md:text-5xl font-semibold tracking-tight text-white">
              Meet The Founder
            </h2>
          </motion.div>

          <motion.div
            {...fadeUp}
            transition={{ duration: 0.6, delay: 0.05 }}
            className="grid lg:grid-cols-5 gap-10 items-center max-w-5xl mx-auto"
          >
            {/* Image card */}
            <div className="lg:col-span-2">
              <div className="relative group">
                <div className="absolute -inset-1 rounded-3xl bg-gradient-to-tr from-primary/40 via-primary/10 to-primary/40 blur-2xl opacity-60 group-hover:opacity-90 transition-opacity duration-700" />
                <div className="relative aspect-[4/5] rounded-3xl overflow-hidden border border-white/10 bg-dark-card shadow-glow-violet">
                  <img
                    src={founderImage}
                    alt="Sukesh Talawar, Founder of FrustFreeOps"
                    className="absolute inset-0 w-full h-full object-cover"
                    loading="lazy"
                  />
                  <div className="absolute bottom-0 left-0 right-0 p-5 bg-gradient-to-t from-black/85 via-black/40 to-transparent">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-white">
                        Sukesh Talawar
                      </span>
                      <BadgeCheck className="w-4 h-4 text-primary" />
                    </div>
                    <div className="text-xs text-white/70">
                      Founder, FrustFreeOps
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Message */}
            <div className="lg:col-span-3">
              <div className="p-8 lg:p-10 rounded-3xl bg-dark-card border border-white/10 backdrop-blur-sm">
                <div className="text-5xl text-primary/40 font-serif leading-none mb-4">
                  "
                </div>
                <p className="text-lg lg:text-xl text-white/85 leading-relaxed mb-5">
                  I've worked directly alongside founders, helping manage
                  operations, streamline workflows, improve support systems, and
                  build the structure businesses need to scale efficiently.
                </p>
                <p className="text-lg lg:text-xl text-white/85 leading-relaxed">
                  FrustFreeOps was created to bring that same operational
                  support, automation, and systems thinking to businesses
                  looking to grow without operational chaos.
                </p>
                <div className="mt-8 pt-6 border-t border-white/10 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary to-primary/40 flex items-center justify-center text-white font-semibold text-sm">
                    ST
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white">
                      Sukesh Talawar
                    </div>
                    <div className="text-xs text-white/55">
                      Founder / CEO, FrustFreeOps
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* TESTIMONIAL */}
      <FounderTestimonial />

      {/* EMAIL CAPTURE */}
      <section className="py-24 lg:py-28 relative bg-dark-base text-white overflow-hidden">
        <div className="absolute inset-0 bg-radial-violet opacity-30" />
        <div className="container px-6 relative z-10">
          <motion.div
            {...fadeUp}
            className="max-w-2xl mx-auto text-center"
          >
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight mb-5 text-white">
              Want More Operational &{" "}
              <span className="text-gradient-purple">Automation Insights?</span>
            </h2>
            <p className="text-lg text-white/65 mb-10 leading-relaxed">
              Join founders receiving practical strategies on operations,
              systems, automation, AI, and scaling without operational
              bottlenecks.
            </p>
            <div className="max-w-md mx-auto rounded-2xl bg-[hsl(252_45%_10%)]/80 border border-white/10 p-6 backdrop-blur-xl text-left">
              <EmailCaptureForm
                source="about_page_signup"
                buttonLabel="Join The List"
              />
            </div>
          </motion.div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="py-32 lg:py-40 relative bg-dark-base text-white overflow-hidden">
        <div className="absolute inset-0 bg-radial-violet opacity-60" />
        <div className="container px-6 relative z-10">
          <motion.div
            {...fadeUp}
            className="max-w-4xl mx-auto text-center"
          >
            <h2 className="text-4xl md:text-5xl lg:text-6xl font-semibold tracking-tight mb-8 text-white">
              Ready to remove operational chaos{" "}
              <span className="text-gradient-purple">from your business?</span>
            </h2>
            <p className="text-lg text-white/65 mb-10 leading-relaxed max-w-2xl mx-auto">
              Let's build the systems, automations, and operational support
              your business needs to scale with confidence.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <a
                href={CALENDLY_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackBookingClick("about_final_cta", "Book Strategy Call")}
                className="group relative inline-flex items-center justify-center gap-3 px-10 py-4 rounded-xl text-primary-foreground font-medium overflow-hidden hover:shadow-[0_0_30px_rgba(124,58,237,0.45)] transition-shadow duration-500"
              >
                <div className="absolute inset-0 rounded-xl overflow-hidden">
                  <div className="absolute inset-[-2px] rounded-xl bg-gradient-to-r from-white/20 via-white/60 to-white/20 animate-border-spin-linear" />
                  <div className="absolute inset-[1px] rounded-xl bg-primary" />
                </div>
                <span className="relative z-10">Book Strategy Call</span>
                <ArrowRight className="relative z-10 w-5 h-5 transition-transform group-hover:translate-x-1" />
              </a>
              <Link
                to="/scaling"
                className="inline-flex items-center justify-center gap-2 px-10 py-4 rounded-xl bg-white/[0.04] border border-white/15 text-white font-medium hover:bg-white/[0.08] hover:border-white/25 transition-all duration-300"
              >
                Explore Our Services
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default About;
