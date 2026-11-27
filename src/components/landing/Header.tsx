import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Menu, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import logoFull from "@/assets/logo-full.svg";
import { trackBookingClick } from "@/lib/analytics";

const navLinks = [
  { label: "Home", href: "/#hero" },
  { label: "Scaling", href: "/scaling" },
  { label: "About", href: "/about" },
];

export const Header = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>("hero");
  const location = useLocation();
  const { user } = useAuth();

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 50);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Scroll-spy: observe in-page sections on the home route
  useEffect(() => {
    if (location.pathname !== "/") {
      setActiveSection("");
      return;
    }

    const ids = navLinks
      .filter((l) => l.href.startsWith("/#"))
      .map((l) => l.href.slice(2));
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => !!el);

    if (!elements.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) setActiveSection(visible[0].target.id);
      },
      {
        rootMargin: "-40% 0px -55% 0px",
        threshold: [0, 0.25, 0.5, 0.75, 1],
      }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [location.pathname]);

  const isActive = (href: string) => {
    if (href.startsWith("/#")) {
      return location.pathname === "/" && activeSection === href.slice(2);
    }
    return location.pathname === href;
  };

  const handleNavClick = (href: string) => {
    setIsMobileMenuOpen(false);
    if (href.startsWith("/#")) {
      const id = href.slice(2);
      if (location.pathname === "/") {
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
      }
    }
  };

  return (
    <motion.header
      initial={{ y: -100 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.6 }}
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 bg-[hsl(252_45%_12%)] ${
        isScrolled ? "border-b border-white/10 shadow-sm" : ""
      }`}
    >
      <div className="container px-6">
        <div className="flex items-center justify-between h-16">
          <Link to="/#hero" onClick={() => handleNavClick("/#hero")} className="flex items-center">
            <img src={logoFull} alt="FrustFreeOps" className="h-7 brightness-0 invert" />
          </Link>

          <nav className="hidden md:flex items-center gap-8">
            {navLinks.map((link) => {
              const isScaling = link.label === "Scaling";
              const active = isActive(link.href);
              const baseClass = isScaling
                ? `relative text-sm font-medium transition-all flex items-center gap-1.5 ${
                    active
                      ? "text-white drop-shadow-[0_0_8px_hsl(252_85%_60%/0.8)]"
                      : "text-primary-foreground hover:text-white hover:drop-shadow-[0_0_6px_hsl(252_85%_60%/0.6)]"
                  }`
                : `relative text-sm transition-colors ${
                    active ? "text-white" : "text-white/70 hover:text-white"
                  }`;

              const underline = active && (
                <motion.span
                  layoutId="nav-active-underline"
                  className="absolute -bottom-1.5 left-0 right-0 h-[2px] rounded-full bg-gradient-to-r from-primary via-[hsl(252_85%_70%)] to-primary shadow-[0_0_8px_hsl(252_85%_60%/0.8)]"
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                />
              );

              return link.href.startsWith("/#") ? (
                <Link
                  key={link.label}
                  to={link.href}
                  onClick={() => handleNavClick(link.href)}
                  className={baseClass}
                  aria-current={active ? "page" : undefined}
                >
                  {link.label}
                  {underline}
                </Link>
              ) : (
                <Link
                  key={link.label}
                  to={link.href}
                  className={baseClass}
                  aria-current={active ? "page" : undefined}
                >
                  {link.label}
                  {isScaling && (
                    <span className="text-[10px] font-semibold bg-primary/10 text-primary px-1.5 py-0.5 rounded-full leading-none">
                      New
                    </span>
                  )}
                  {underline}
                </Link>
              );
            })}
          </nav>

          <div className="hidden md:flex items-center gap-3">
            <Button asChild size="sm" variant="outline" className="border-primary-foreground/30 text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground">
              <Link to={user ? "/dashboard" : "/auth"}>{user ? "Dashboard" : "Sign in"}</Link>
            </Button>
            <Button asChild size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90">
              <Link to="/book-call" onClick={() => trackBookingClick("header", "Get Started")}>Get Started</Link>
            </Button>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={isMobileMenuOpen ? "Close navigation" : "Open navigation"}
            className="md:hidden text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          >
            {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </Button>
        </div>

        {isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            className="md:hidden py-4 border-t border-border"
          >
            <nav className="flex flex-col gap-3">
              {navLinks.map((link) => (
                <Link
                  key={link.label}
                  to={link.href}
                  className="text-sm text-muted-foreground hover:text-foreground py-2"
                  onClick={() => handleNavClick(link.href)}
                >
                  {link.label}
                </Link>
              ))}
              <Button asChild size="sm" variant="outline" className="mt-2 border-border text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground">
                <Link to={user ? "/dashboard" : "/auth"}>{user ? "Dashboard" : "Sign in"}</Link>
              </Button>
              <Button asChild size="sm" className="mt-2">
                <Link to="/book-call" onClick={() => trackBookingClick("mobile_menu", "Get Started")}>Get Started</Link>
              </Button>
            </nav>
          </motion.div>
        )}
      </div>
    </motion.header>
  );
};
