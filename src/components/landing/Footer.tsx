import { Link } from "react-router-dom";
import logoFull from "@/assets/logo-full.svg";
import { EmailCaptureForm } from "@/components/EmailCaptureForm";

export const Footer = () => {
  return (
    <footer className="border-t border-white/10 bg-[hsl(252_45%_12%)] text-white">
      {/* Newsletter band */}
      <div className="border-b border-white/10">
        <div className="container px-6 py-14">
          <div className="max-w-5xl mx-auto grid md:grid-cols-2 gap-8 items-center">
            <div>
              <h3 className="text-2xl md:text-3xl font-semibold tracking-tight mb-2 text-white">
                Weekly Operations & Automation Insights
              </h3>
              <p className="text-white/65">
                Practical systems, automation ideas, and operational strategies
                for growing businesses.
              </p>
            </div>
            <EmailCaptureForm
              source="footer_signup"
              buttonLabel="Subscribe"
              showFirstName={false}
              variant="footer"
            />
          </div>
        </div>
      </div>

      <div className="container px-6 py-12">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          <Link to="/">
            <img src={logoFull} alt="FrustFreeOps" className="h-6 brightness-0 invert" />
          </Link>

          <nav className="flex items-center gap-6 text-sm text-white/70">
            <Link to="/" className="hover:text-white transition-colors">Home</Link>
            <Link to="/scaling" className="hover:text-white transition-colors">Scaling</Link>
            <Link to="/about" className="hover:text-white transition-colors">About</Link>
            <Link to="/book-call" className="hover:text-white transition-colors">Book a Call</Link>
          </nav>

          <p className="text-sm text-white/60">
            © {new Date().getFullYear()} FrustFreeOps. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
};
