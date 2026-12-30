import { Link, useLocation } from "react-router-dom";
import { Header } from "@/components/landing/Header";
import { Footer } from "@/components/landing/Footer";
import { SEO } from "@/components/SEO";
import { TermsText } from "@/components/TermsText";
import { PrivacyText } from "@/components/PrivacyText";
import { TERMS_HEADING } from "@/lib/terms";

const Legal = () => {
  const privacy = useLocation().pathname === "/privacy";
  const title = privacy ? "Privacy Policy" : TERMS_HEADING;
  return (
    <div className="public-theme min-h-screen bg-background text-foreground">
      <SEO title={`${title} | FrustFreeOps`} description={privacy ? "Privacy Policy for the FrustFreeOps task marketplace: information we collect, how we use it, sharing, security and your rights." : "Terms of Service & Escrow Policy for the FrustFreeOps task marketplace: payments, fees, milestones, cancellations, disputes and governing law."} path={privacy ? "/privacy" : "/terms"} />
      <Header />
      <main className="container px-6 pb-20 pt-32">
        <article className="mx-auto max-w-3xl break-words">
          <p className="mb-3 text-sm font-medium text-muted-foreground">FrustFreeOps</p>
          <h1 className="text-3xl font-semibold sm:text-4xl">{title}</h1>
          <div className="mt-8 text-base leading-8 text-muted-foreground">
            {privacy ? <PrivacyText /> : <TermsText />}
          </div>
          <nav aria-label="Legal pages" className="mt-12 flex flex-wrap gap-6 border-t border-border pt-6 text-sm">
            <Link to={privacy ? "/terms" : "/privacy"} className="text-primary underline underline-offset-4">{privacy ? "Terms of Service & Escrow Policy" : "Privacy Policy"}</Link>
            <Link to="/" className="text-muted-foreground hover:text-foreground">Back to home</Link>
          </nav>
        </article>
      </main>
      <Footer />
    </div>
  );
};

export default Legal;
