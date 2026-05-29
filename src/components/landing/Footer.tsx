import { Link } from "react-router-dom";
import logoFull from "@/assets/logo-full.svg";

export const Footer = () => {
  return (
    <footer className="border-t border-white/10 bg-[hsl(252_45%_12%)] text-white">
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
