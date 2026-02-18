import { Header } from "@/components/landing/Header";
import { Hero } from "@/components/landing/Hero";
import { TrustIndicators } from "@/components/landing/TrustIndicators";
import { PainPoints } from "@/components/landing/PainPoints";
import { Solutions } from "@/components/landing/Solutions";
import { WhoWeHelp } from "@/components/landing/WhoWeHelp";
import { Services } from "@/components/landing/Services";
import { Timeline } from "@/components/landing/Timeline";
import { WhyDifferent } from "@/components/landing/WhyDifferent";
import { Results } from "@/components/landing/Results";
import { Pricing } from "@/components/landing/Pricing";
import { FAQ } from "@/components/landing/FAQ";
import { FinalCTA } from "@/components/landing/FinalCTA";
import { Careers } from "@/components/landing/Careers";
import { Footer } from "@/components/landing/Footer";

const Index = () => {
  return (
    <main className="min-h-screen bg-background">
      <Header />
      <Hero />
      <TrustIndicators />
      <PainPoints />
      <Solutions />
      <WhoWeHelp />
      <section id="services">
        <Services />
      </section>
      <section id="process">
        <Timeline />
      </section>
      <WhyDifferent />
      <Results />
      <section id="about">
        <Pricing />
      </section>
      <section id="faq">
        <FAQ />
      </section>
      <FinalCTA />
      <Careers />
      <Footer />
    </main>
  );
};

export default Index;
