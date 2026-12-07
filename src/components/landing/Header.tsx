import { useEffect, useState } from "react";
import { ChevronDown, LogOut, Menu, X } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { disablePush } from "@/lib/push";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import logoFull from "@/assets/logo-full.svg";

const navLinks = [
  { label: "Home", href: "/#hero" },
  { label: "How it works", href: "/#how-it-works" },
  { label: "About", href: "/about" },
];

export const Header = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("hero");
  const location = useLocation();
  const { user } = useAuth();
  const navigate = useNavigate();
  // Same sign-out as the workspace header: this device stops receiving push notifications first.
  const signOut = async () => { setMenuOpen(false); await disablePush().catch(() => undefined); await supabase.auth.signOut(); navigate("/"); };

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
    <header className="public-theme public-header fixed inset-x-0 top-0 z-50 border-b text-foreground">
      <div className="container px-4 sm:px-6">
        <div className="flex h-16 items-center justify-between gap-4">
          <Link to="/#hero" aria-label="FrustFreeOps home" onClick={() => onNavigate("/#hero")} className="shrink-0">
            <img src={logoFull} alt="FrustFreeOps" className="h-6 brightness-0 dark:invert sm:h-7" />
          </Link>
          <nav aria-label="Main navigation" className="hidden items-center gap-2 md:flex">
            {navLinks.map(link => <Link key={link.label} to={link.href} onClick={() => onNavigate(link.href)} aria-current={active(link.href) ? "page" : undefined} className="public-nav-link px-3 py-2 text-sm font-medium">{link.label}</Link>)}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            {user ? <div className="flex items-center">
              <Button asChild size="sm" className="rounded-r-none"><Link to="/dashboard">Dashboard</Link></Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button size="sm" className="rounded-l-none border-l border-primary-foreground/30 px-2" aria-label="Account menu"><ChevronDown aria-hidden="true" /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => void signOut()}><LogOut aria-hidden="true" />Sign out</DropdownMenuItem></DropdownMenuContent>
              </DropdownMenu>
            </div> : <>
              <Button asChild size="sm" variant="outline"><Link to="/auth">Sign in</Link></Button>
              <Button asChild size="sm"><Link to="/auth?mode=signup&role=client">Post a Task</Link></Button>
              <Button asChild size="sm" variant="outline"><Link to="/auth?mode=signup&role=worker">Find Work</Link></Button>
            </>}
          </div>
          <Button variant="ghost" size="icon" className="md:hidden" aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} aria-controls="mobile-navigation" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</Button>
        </div>
        {menuOpen && <nav id="mobile-navigation" aria-label="Mobile navigation" className="flex flex-col gap-3 border-t border-border py-4 md:hidden">
          {navLinks.map(link => <Link key={link.label} to={link.href} onClick={() => onNavigate(link.href)} aria-current={active(link.href) ? "page" : undefined} className="public-nav-link px-3 py-2 text-sm font-medium">{link.label}</Link>)}
          {user ? <>
            <Button asChild><Link to="/dashboard">Dashboard</Link></Button>
            <Button variant="outline" onClick={() => void signOut()}><LogOut aria-hidden="true" />Sign out</Button>
          </> : <>
            <Button asChild variant="outline"><Link to="/auth">Sign in</Link></Button>
            <Button asChild><Link to="/auth?mode=signup&role=client">Post a Task</Link></Button>
            <Button asChild variant="outline"><Link to="/auth?mode=signup&role=worker">Find Work</Link></Button>
          </>}
        </nav>}
      </div>
    </header>
  );
};
