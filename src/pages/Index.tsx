import { Header } from "@/components/landing/Header";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { Pricing } from "@/components/landing/Pricing";
import { Footer } from "@/components/landing/Footer";
import { ScrollToTop } from "@/components/ScrollToTop";
import { SEO } from "@/components/SEO";

const Index = () => {
  return (
    <main className="min-h-screen bg-background">
      <SEO
        title="FrustFreeOps | Trained Virtual Executive Assistants in 48 Hours"
        description="Hire a pre-vetted, trained Virtual Executive Assistant in 48 hours. Flexible and full-time plans for 7-8 figure businesses."
        path="/"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "Organization",
            name: "FrustFreeOps",
            url: "https://frustfreeops.com/",
            email: "reach@frustfreeops.com",
          },
          {
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: "FrustFreeOps",
            url: "https://frustfreeops.com/",
          },
        ]}
      />
      <Header />
      <Hero />
      <HowItWorks />
      <Pricing />
      <Footer />
      <ScrollToTop />
    </main>
  );
};

export default Index;
