import { motion } from "framer-motion";
import { ArrowRight, Bot, Cog, Globe, Workflow, FileText, Phone } from "lucide-react";
import { Link } from "react-router-dom";
import { Header } from "@/components/landing/Header";
import { Footer } from "@/components/landing/Footer";
import { Button } from "@/components/ui/button";
import { SEO } from "@/components/SEO";
import { trackBookingClick } from "@/lib/analytics";

const systemsFeatures = [
  { icon: Workflow, title: "Workflow Automation", desc: "Automate repetitive tasks across your tools — CRM, email, project management, and more." },
  { icon: Cog, title: "CRM Setup & Optimization", desc: "Get a CRM tailored to your sales process with automated follow-ups and pipeline tracking." },
  { icon: FileText, title: "SOPs & Documentation", desc: "We build detailed SOPs so your team can operate without bottlenecks." },
];

const aiFeatures = [
  { icon: Phone, title: "AI Call Handling", desc: "Never miss a lead. Our AI voice agents answer calls, qualify prospects, and book appointments 24/7." },
  { icon: Bot, title: "Automated Follow-ups", desc: "AI-powered follow-up sequences across email, SMS, and voice to close more deals." },
  { icon: Globe, title: "Multilingual Support", desc: "Serve customers in multiple languages with natural-sounding AI voice agents." },
];

const Scaling = () => {
  return (
    <main className="min-h-screen bg-background">
      <SEO
        title="Scale With Systems & AI Voice Agents | FrustFreeOps"
        description="Custom workflow automation, CRM setup, SOPs, and AI voice agents that handle calls and follow-ups 24/7. Scale without hiring more people."
        path="/scaling"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "Service",
          name: "Systems & AI Voice Agents",
          provider: { "@type": "Organization", name: "FrustFreeOps" },
          description: "Workflow automation, CRM setup, SOPs, and AI voice agents for calls and follow-ups.",
          areaServed: "Worldwide",
        }}
      />
      <Header />

      {/* Hero */}
      <section className="relative pt-32 pb-20 bg-gradient-hero overflow-hidden">
        <div className="absolute top-20 right-10 w-72 h-72 bg-primary/10 rounded-full blur-3xl" />
        <div className="container px-6 relative z-10">
          <div className="max-w-3xl mx-auto text-center">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-medium mb-8"
            >
              Systems + AI
            </motion.div>
            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="text-4xl md:text-5xl lg:text-6xl font-bold leading-[1.1] tracking-tight mb-6"
            >
              Scale your business{" "}
              <span className="text-gradient-purple">without hiring more people</span>
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mb-10"
            >
              We build systems and deploy AI agents that run your operations on autopilot.
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              className="flex flex-col sm:flex-row items-center justify-center gap-4"
            >
              <Button asChild size="lg" className="text-base px-8">
                <Link to="/book-call" onClick={() => trackBookingClick("scaling_hero", "Book Strategy Call")}>Book Strategy Call <ArrowRight className="w-4 h-4 ml-1" /></Link>
              </Button>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Systems Build */}
      <section className="py-24 lg:py-32">
        <div className="container px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center max-w-2xl mx-auto mb-16"
          >
            <span className="text-primary text-sm font-semibold tracking-wider uppercase mb-4 block">
              Systems Build
            </span>
            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              Custom systems for your operations
            </h2>
            <p className="text-lg text-muted-foreground">
              We design and build the workflows, automations, and documentation your business needs to run smoothly.
            </p>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
            {systemsFeatures.map((f, i) => (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="p-8 rounded-2xl bg-card border border-border shadow-card"
              >
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-6">
                  <f.icon className="w-6 h-6 text-primary" />
                </div>
                <h3 className="text-lg font-semibold mb-2">{f.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* AI Voice Agent */}
      <section className="py-24 lg:py-32 bg-gradient-section">
        <div className="container px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center max-w-2xl mx-auto mb-16"
          >
            <span className="text-primary text-sm font-semibold tracking-wider uppercase mb-4 block">
              AI Voice Agent
            </span>
            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              AI-powered call handling & follow-ups
            </h2>
            <p className="text-lg text-muted-foreground">
              Deploy intelligent voice agents that handle calls, qualify leads, and follow up automatically.
            </p>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
            {aiFeatures.map((f, i) => (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="p-8 rounded-2xl bg-card border border-border shadow-card"
              >
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-6">
                  <f.icon className="w-6 h-6 text-primary" />
                </div>
                <h3 className="text-lg font-semibold mb-2">{f.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
              </motion.div>
            ))}
          </div>

          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="text-center mt-12"
          >
            <Button asChild size="lg" className="text-base px-8">
              <Link to="/book-call" onClick={() => trackBookingClick("scaling_ai", "Book Strategy Call")}>Book Strategy Call <ArrowRight className="w-4 h-4 ml-1" /></Link>
            </Button>
          </motion.div>
        </div>
      </section>

      <Footer />
    </main>
  );
};

export default Scaling;
