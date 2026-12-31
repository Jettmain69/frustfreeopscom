import { Link } from "react-router-dom";
import logoFull from "@/assets/logo-full.svg";

export const Footer = () => (
  <footer className="public-theme public-footer border-t border-border text-foreground">
    <div className="container px-6 py-10">
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
        <div><Link to="/#hero" aria-label="FrustFreeOps home"><img src={logoFull} alt="FrustFreeOps" className="h-6" /></Link><p className="mt-3 text-sm text-muted-foreground">Quick projects. Flexible work. No monthly retainers.</p></div>
        <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-muted-foreground">
          <Link to="/#how-it-works" className="hover:text-foreground">How it works</Link>
          <Link to="/explore" className="hover:text-foreground">Connecting</Link>
          <Link to="/auth?mode=signup&role=client" className="hover:text-foreground">Post a Task</Link>
          <Link to="/auth?mode=signup&role=worker" className="hover:text-foreground">Find Work</Link>
          <Link to="/team-login" className="hover:text-foreground">Team sign-in</Link>
          <a href="mailto:reach@frustfreeops.com" className="hover:text-foreground">Contact us at: reach@frustfreeops.com</a>
          <Link to="/terms" className="hover:text-foreground">Terms</Link>
          <a href="https://www.instagram.com/frustfreeops" target="_blank" rel="noopener noreferrer" className="hover:text-foreground">Instagram</a>
          <Link to="/privacy" className="hover:text-foreground">Privacy Policy</Link>
        </nav>
      </div>
      <p className="mt-8 border-t border-border pt-5 text-xs text-muted-foreground">© {new Date().getFullYear()} FrustFreeOps. All rights reserved.</p>
    </div>
  </footer>
);
