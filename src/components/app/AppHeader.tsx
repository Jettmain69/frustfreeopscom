import { NavLink, Link, useNavigate } from "react-router-dom";
import { LogOut, Settings, User } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import logoFull from "@/assets/logo-full.svg";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/home", label: "Home" },
  { to: "/workers", label: "Workers" },
  { to: "/fast", label: "Dashtask (Fast)" },
  { to: "/suggestions", label: "Suggestion Box" },
  { to: "/dashboard", label: "My Workspace" },
];

const initials = (name?: string | null) => (name ?? "?").split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]?.toUpperCase()).join("") || "?";

export function AppHeader() {
  const { profile, role, teamRole } = useAuth();
  const navigate = useNavigate();
  const links = [...NAV, ...(role === "worker" ? [{ to: "/wallet", label: "Wallet" }] : []), ...(teamRole ? [{ to: "/admin", label: "Admin" }] : [])];
  const signOut = async () => { await supabase.auth.signOut(); navigate("/auth"); };

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
      <div className="container flex min-h-16 items-center gap-4 px-6 py-3">
        <Link to="/" aria-label="FrustFreeOps home" className="flex shrink-0 items-center">
          <img src={logoFull} alt="FrustFreeOps" className="h-7 brightness-0 invert" />
        </Link>
        <nav aria-label="Main" className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
          {links.map(l => (
            <NavLink key={l.to} to={l.to} end={l.to === "/dashboard"} className={({ isActive }) => cn("whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors", isActive ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
              {l.label}
            </NavLink>
          ))}
        </nav>
        <DropdownMenu>
          <DropdownMenuTrigger className="flex shrink-0 items-center gap-2 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Account menu">
            <Avatar className="h-9 w-9"><AvatarFallback className="bg-primary text-primary-foreground text-sm">{initials(profile?.name)}</AvatarFallback></Avatar>
            <span className="hidden max-w-[10rem] truncate text-sm font-medium lg:inline">{profile?.name}</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel><p className="truncate">{profile?.name}</p><p className="truncate text-xs font-normal text-muted-foreground">{profile?.email}</p></DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => navigate("/profile")}><User />Profile</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => navigate("/settings")}><Settings />Settings</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => void signOut()}><LogOut />Sign Out</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
