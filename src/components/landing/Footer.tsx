import { Link } from "react-router-dom";
import logoFull from "@/assets/logo-full.svg";

export const Footer = () => {
  return (
    <footer className="py-12 border-t border-border bg-card">
      <div className="container px-6">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          <Link to="/">
            <img src={logoFull} alt="FrustFreeOps" className="h-6" />
          </Link>

          <nav className="flex items-center gap-6 text-sm text-muted-foreground">
            <Link to="/" className="hover:text-foreground transition-colors">Home</Link>
            <Link to="/scaling" className="hover:text-foreground transition-colors">Scaling</Link>
            <Link to="/book-call" className="hover:text-foreground transition-colors">Book a Call</Link>
          </nav>

          <p className="text-sm text-muted-foreground">
            © {new Date().getFullYear()} FrustFreeOps. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
};
