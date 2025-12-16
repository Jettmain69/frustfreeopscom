import { Header } from "@/components/landing/Header";
import { Hero } from "@/components/landing/Hero";
import { PainPoints } from "@/components/landing/PainPoints";
import { WhoWeHelp } from "@/components/landing/WhoWeHelp";
import { Problems } from "@/components/landing/Problems";
import { Services } from "@/components/landing/Services";
import { WhyDifferent } from "@/components/landing/WhyDifferent";
import { Results } from "@/components/landing/Results";
import { TrustedOperators } from "@/components/landing/TrustedOperators";
import { Pricing } from "@/components/landing/Pricing";
import { Testimonials } from "@/components/landing/Testimonials";
import { TrialOffer } from "@/components/landing/TrialOffer";
import { Guarantees } from "@/components/landing/Guarantees";
import { Timeline } from "@/components/landing/Timeline";
import { TrustIndicators } from "@/components/landing/TrustIndicators";
import { FAQ } from "@/components/landing/FAQ";
import { FinalCTA } from "@/components/landing/FinalCTA";
import { Footer } from "@/components/landing/Footer";

const Index = () => {
  return (
    <main className="min-h-screen bg-background">
      <Header />
      <Hero />
      <TrustIndicators />
      <PainPoints />
      <WhoWeHelp />
      <Problems />
      <section id="services">
        <Services />
      </section>
      <WhyDifferent />
      <Results />
      <TrustedOperators />
      <section id="about">
        <Pricing />
      </section>
      <Testimonials />
      <TrialOffer />
      <Guarantees />
      <section id="process">
        <Timeline />
      </section>
      <section id="faq">
        <FAQ />
      </section>
      <FinalCTA />
      <Footer />
    </main>
  );
};

export default Index;
