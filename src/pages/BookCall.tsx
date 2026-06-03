import { useEffect } from "react";
import { motion } from "framer-motion";
import { Header } from "@/components/landing/Header";
import { Footer } from "@/components/landing/Footer";
import { SEO } from "@/components/SEO";

const CALENDLY_URL = "https://calendly.com/talawarsukesh/30min";

const BookCall = () => {
  useEffect(() => {
    const script = document.createElement("script");
    script.src = "https://assets.calendly.com/assets/external/widget.js";
    script.async = true;
    document.body.appendChild(script);
    return () => {
      document.body.removeChild(script);
    };
  }, []);

  return (
    <main className="min-h-screen bg-background">
      <SEO
        title="Book a Discovery Call | FrustFreeOps"
        description="Schedule a free discovery call to see how FrustFreeOps can take operations off your plate and help your business grow."
        path="/book-call"
      />
      <Header />

      <section className="pt-32 pb-20">
        <div className="container px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center max-w-2xl mx-auto mb-16"
          >
            <span className="text-primary text-sm font-semibold tracking-wider uppercase mb-4 block">
              Let's Talk
            </span>
            <h1 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4">
              Book a Discovery Call
            </h1>
            <p className="text-lg text-muted-foreground">
              Schedule a free call to discuss how we can help your business grow.
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="max-w-3xl mx-auto rounded-2xl overflow-hidden border border-border bg-card"
          >
            <div
              className="calendly-inline-widget"
              data-url={CALENDLY_URL}
              style={{ minWidth: "320px", height: "700px" }}
            />
          </motion.div>
        </div>
      </section>

      <Footer />
    </main>
  );
};

export default BookCall;
