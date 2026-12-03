import { Link, useLocation } from "react-router-dom";
import { Header } from "@/components/landing/Header";
import { Footer } from "@/components/landing/Footer";
import { SEO } from "@/components/SEO";
import { TermsText } from "@/components/TermsText";

const Legal = () => {
  const privacy = useLocation().pathname === "/privacy";
  const title = privacy ? "Privacy Policy" : "Terms of Service";
  return (
    <div className="workspace-theme min-h-screen bg-background text-foreground">
      <SEO title={`${title} | FrustFreeOps`} description={privacy ? "Privacy Policy for the FrustFreeOps task marketplace. Full content is coming soon." : "Terms of Service for the FrustFreeOps task marketplace: accounts, tasks, payments, disputes and cancellations."} path={privacy ? "/privacy" : "/terms"} />
      <Header />
      <main className="container px-6 pb-20 pt-32">
        <article className="mx-auto max-w-3xl break-words">
          <p className="mb-3 text-sm font-medium text-muted-foreground">FrustFreeOps</p>
          <h1 className="text-3xl font-semibold sm:text-4xl">{title}</h1>
          <div className="mt-8 space-y-8 text-base leading-8 text-muted-foreground">
            {privacy ? <section className="space-y-3">
              <h2 className="text-xl font-semibold text-foreground">Content coming soon</h2>
              <p>This is a placeholder page. The full {title.toLowerCase()} will be added here.</p>
            </section> : <TermsText />}
            {privacy && <>
              <section className="space-y-3">
                <h2 className="text-xl font-semibold text-foreground">Account and marketplace information</h2>
                <p>Lovable Cloud stores your account information, profile details, optional country and work preferences, terms acceptance and acceptance time, tasks, submissions, uploaded files, messages, ratings, and wallet and payout records. These records support your account and marketplace activity. Sign-in session information is stored in your browser to keep you signed in. Task participants and authorized administrators can access information according to their marketplace permissions.</p>
              </section>
              <section className="space-y-3">
                <h2 className="text-xl font-semibold text-foreground">Visitor analytics</h2>
                <p>We record clicks and other actions for every visitor, unless your browser sends a Global Privacy Control signal.</p>
                <p>We count basic visit statistics for every visitor: pages visited, time on page, page speed and errors. This uses no cookies and doesn’t identify you.</p>
                <p>Our analytics also records where visitors came from, their country, browser, operating system and device type. It stores nothing on your device, doesn’t keep IP addresses and doesn’t identify visitors. Detailed data is kept for 90 days and daily summaries for a year.</p>
                <p>Lovable collects this data for us. <a href="https://lovable.dev/privacy" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">Lovable’s privacy policy</a> explains how it handles it.</p>
              </section>
              <section className="space-y-3">
                <h2 className="text-xl font-semibold text-foreground">Hosting and fonts</h2>
                <p>Our hosting provider sets one strictly necessary cookie. It makes sure every page you load comes from the same version of the site. It holds no information about you and expires within 7 days.</p>
                <p>Fonts are loaded from Google Fonts. Your browser connects to Google to download them, sharing connection information such as your IP address and browser request details with Google.</p>
              </section>
            </>}
          </div>
          <nav aria-label="Legal pages" className="mt-12 flex flex-wrap gap-6 border-t border-border pt-6 text-sm">
            <Link to={privacy ? "/terms" : "/privacy"} className="text-primary underline underline-offset-4">{privacy ? "Terms of Service" : "Privacy Policy"}</Link>
            <Link to="/" className="text-muted-foreground hover:text-foreground">Back to home</Link>
          </nav>
        </article>
      </main>
      <Footer />
    </div>
  );
};

export default Legal;