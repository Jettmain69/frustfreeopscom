import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import logoFull from "@/assets/logo-full.svg";

const navLinks = [
  { label: "Home", href: "/#hero" },
  { label: "How it works", href: "/#how-it-works" },
  { label: "About", href: "/about" },
  { label: "FAQ & Guide", href: "/guide" },
];

export const Header = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("hero");
  const location = useLocation();
  const { user } = useAuth();

  useEffect(() => {
    setMenuOpen(false);
    if (location.pathname !== "/") return;
    const id = location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
    const elements = ["hero", "how-it-works"].map(id => document.getElementById(id)).filter((el): el is HTMLElement => Boolean(el));
    const observer = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio);
      if (visible[0]) setActiveSection(visible[0].target.id);
    }, { rootMargin: "-20% 0px -50% 0px" });
    elements.forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, [location.pathname, location.hash]);

  const onNavigate = (href: string) => {
    setMenuOpen(false);
    if (location.pathname === "/" && href.startsWith("/#")) {
      document.getElementById(href.slice(2))?.scrollIntoView({ behavior: "smooth" });
    }
  };
  const active = (href: string) => href.startsWith("/#")
    ? location.pathname === "/" && activeSection === href.slice(2)
    : location.pathname === href;

  return (
    <header className="workspace-theme fixed inset-x-0 top-0 z-50 border-b border-border bg-card text-foreground">
      <div className="container px-4 sm:px-6">
        <div className="flex h-16 items-center justify-between gap-4">
          <Link to="/#hero" aria-label="FrustFreeOps home" onClick={() => onNavigate("/#hero")} className="shrink-0">
            <img src={logoFull} alt="FrustFreeOps" className="h-6 brightness-0 invert sm:h-7" />
          </Link>
          <nav aria-label="Main navigation" className="hidden items-center gap-6 md:flex">
            {navLinks.map(link => <Link key={link.label} to={link.href} onClick={() => onNavigate(link.href)} aria-current={active(link.href) ? "page" : undefined} className={`border-b-2 py-1 text-sm transition-colors ${active(link.href) ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{link.label}</Link>)}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            <Button asChild size="sm" variant="outline"><Link to={user ? "/dashboard" : "/auth"}>{user ? "Dashboard" : "Sign in"}</Link></Button>
            <Button asChild size="sm"><Link to="/auth?mode=signup&role=client">Post a Task</Link></Button>
            <Button asChild size="sm" variant="outline"><Link to="/auth?mode=signup&role=worker">Find Work</Link></Button>
          </div>
          <Button variant="ghost" size="icon" className="md:hidden" aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} aria-controls="mobile-navigation" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</Button>
        </div>
        {menuOpen && <nav id="mobile-navigation" aria-label="Mobile navigation" className="flex flex-col gap-3 border-t border-border py-4 md:hidden">
          {navLinks.map(link => <Link key={link.label} to={link.href} onClick={() => onNavigate(link.href)} className="py-2 text-sm text-muted-foreground hover:text-foreground">{link.label}</Link>)}
          <Button asChild variant="outline"><Link to={user ? "/dashboard" : "/auth"}>{user ? "Dashboard" : "Sign in"}</Link></Button>
          <Button asChild><Link to="/auth?mode=signup&role=client">Post a Task</Link></Button>
          <Button asChild variant="outline"><Link to="/auth?mode=signup&role=worker">Find Work</Link></Button>
        </nav>}
      </div>
    </header>
  );
};
