import { Header } from "@/components/landing/Header";
import { Hero } from "@/components/landing/Hero";
import { TrustStrip } from "@/components/landing/TrustStrip";
import { FounderTestimonial } from "@/components/landing/FounderTestimonial";
import { WhyAutomate } from "@/components/landing/WhyAutomate";
import { ServicesGrid } from "@/components/landing/ServicesGrid";
import { AIAutomationSystems } from "@/components/landing/AIAutomationSystems";
import { SystemsShowcase } from "@/components/landing/SystemsShowcase";
import { Transformation } from "@/components/landing/Transformation";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { LeadMagnet } from "@/components/landing/LeadMagnet";

import { FinalCTA } from "@/components/landing/FinalCTA";
import { Footer } from "@/components/landing/Footer";
import { ScrollToTop } from "@/components/ScrollToTop";
import { SEO } from "@/components/SEO";


const Index = () => {
  return (
    <main className="min-h-screen bg-dark-base">
      <SEO
        title="FrustFreeOps | Operations, Automation & AI Infrastructure"
        description="We help founders scale through people, systems & AI — operations support, workflow automation, and AI infrastructure that remove bottlenecks and free up time for growth."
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
      <TrustStrip />
      <FounderTestimonial />
      <ServicesGrid />
      <LeadMagnet />
      <WhyAutomate />
      <AIAutomationSystems />
      <SystemsShowcase />
      <Transformation />

      <HowItWorks />
      
      <FinalCTA />
      <Footer />
      <ScrollToTop />
    </main>
  );
};

export default Index;
