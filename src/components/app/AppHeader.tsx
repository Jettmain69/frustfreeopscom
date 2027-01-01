import { canUseQuotations } from "@/lib/quotes";
import { ThemeToggle } from "@/components/app/ThemeToggle";
import { disablePush } from "@/lib/push";
import { ProfileDialog } from "@/components/app/ProfileDialog";
import { TeamSecurityButton } from "@/components/admin/TeamSecurityButton";
import { Button } from "@/components/ui/button";
import { currentSection, sections } from "@/lib/connecting/navigation";
import { useEffect, useState } from "react";
import { NavLink, Link, useLocation, useNavigate } from "react-router-dom";
import { Bell, Briefcase, Earth, DoorOpen, ChevronsUpDown, Crown, Home, ChevronDown, LightbulbIcon, FileText, Heart, LogOut, Menu, MessageSquare, Repeat, Settings, Shield, User, Wallet, Zap, BadgeCheck, CircleAlert } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { UserAvatar } from "@/components/app/UserAvatar";
import { useRoleSwitch } from "@/components/app/use-role-switch";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import logoFull from "@/assets/logo-full.svg";
import { cn } from "@/lib/utils";
import { ProTag } from "@/components/ProTag";
import { FoundingBadge } from "@/components/FoundingBadge";
import { FoundingCelebration } from "@/components/founding/FoundingCelebration";
import { CompletionRing } from "@/components/app/ProfileCompletion";
import { clientProfileCompletion } from "@/lib/client-profile";
import { workerProfileCompletion } from "@/lib/worker-profile";
import { memberRoleLabel } from "@/lib/member-wording";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { useNotifications } from "@/hooks/use-notifications";
import { useDirectMessageAlerts, useDirectUnread } from "@/hooks/use-direct-messages";
import { FestiveBells, SantaHat } from "@/components/app/Festive";
import { useLiveUpdates } from "@/hooks/use-live-updates";
import { useNotificationToasts } from "@/hooks/use-notification-toasts";
import { useDashtaskNew } from "@/hooks/use-dashtask";
import { useConnectingFlags } from "@/hooks/use-connecting";
import { CosmicBackground } from "@/components/connecting/CosmicBackground";
import { loadSettings } from "@/components/connecting/controls";
import { unreadQuoteResponseCount } from "@/lib/quotes";
import { usePushOpen } from "@/hooks/use-push-open";
import { NotificationsList } from "@/components/tasks/WorkerNotifications";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

const LABELS: Record<string, string> = { home: "Home", connecting: "Connecting", dashboard: "My Tasks", workers: "Professionals", quotes: "Quotations", messages: "Messages", fast: "Dashtask", wallet: "Wallet", dto: "DTO", waitlist: "Waitlist", suggestions: "Suggestions", support: "Support", admin: "Admin", users: "Users", disputes: "Disputes", reports: "Reports", activity: "Activity Log", revenue: "Revenue", tasks: "Tasks", payouts: "Payouts", guide: "FAQ & Guide", upgrade: "Upgrade to Pro", profile: "Profile", settings: "Settings", "payout-setup": "Payout Setup" };

function useLinks() {
  const { role, teamRole, profile, viewOnly } = useAuth();
  const { data: unreadMessages = 0 } = useDirectUnread();
  const { quoteNotifications } = useNotifications();
  const dashtaskNew = useDashtaskNew();
  // Team-only accounts browse these sections view-only; Wallet is left out (owner, 28 Dec 2026) and Suggestions opens the Suggestion Box.
  if (viewOnly) return [
    { to: "/quotes", label: "Quotations", icon: FileText },
    { to: "/fast", label: "Dashtask", icon: Zap, count: dashtaskNew },
    { to: "/dto", label: "DTO", icon: DoorOpen },
    { to: "/messages", label: "Customer support", icon: MessageSquare, count: unreadMessages },
    ...(teamRole ? [{ to: "/admin", label: "Admin", icon: Shield }, { to: "/admin/suggestions", label: "Suggestions", icon: LightbulbIcon }] : []),
  ];
  return [
    ...(role === "client" ? [{ to: "/client-tools", label: "Client Tools", icon: Briefcase }] : []),
    // No Workers entry in the menu for anyone (owner, 6 Dec 2026); the team opens the directory from Admin or /workers.
    { to: "/quotes", label: "Quotations", icon: FileText, pro: !canUseQuotations(profile?.plan, role), count: role === "client" && profile?.plan === "pro" ? unreadQuoteResponseCount(quoteNotifications) : 0 },
    // Clients do not see Dashtask unless they are on the team (owner, 8 Dec 2026); workers find urgent tasks there.
    ...(role === "client" && !teamRole ? [] : [{ to: "/fast", label: "Dashtask", icon: Zap, count: dashtaskNew }]),
    ...(role === "worker" ? [{ to: "/wallet", label: "Wallet", icon: Wallet }, { to: "/dto", label: "DTO", icon: DoorOpen }] : []),
    { to: "/messages", label: "Customer support", icon: MessageSquare, count: unreadMessages },
    ...(teamRole ? [{ to: "/admin", label: "Admin", icon: Shield }] : []),
    { to: "/suggestions", label: "Suggestions", icon: LightbulbIcon },
  ];
}

/** The section name grows a little while its row is hovered or focused, without moving its neighbours. */
const GROW = "inline-block origin-left transition-transform duration-150 group-hover:scale-110 group-focus-visible:scale-110 motion-reduce:transition-none";

function NavList({ onNavigate, onNotifications }: { onNavigate?: () => void; onNotifications: () => void }) {
  const links = useLinks();
  const { role, viewOnly } = useAuth();
  const { pathname, search } = useLocation();
  const active = currentSection(pathname, search);
  const [expanded, setExpanded] = useState(true);
  const open = !!active || expanded;
  const { unread } = useNotifications();
  const row = "nav-item group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors";
  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {(role === "worker" || viewOnly) && <NavLink to="/home" onClick={onNavigate} className={({ isActive }) => cn(row, isActive && "nav-active")}>
        <Home className="h-4 w-4" /><span className={GROW}>Home</span>
      </NavLink>}
      <button type="button" className={row} aria-expanded={open} aria-disabled={!!active}
        onClick={() => { if (!active) setExpanded(!expanded); }}>
        <Earth className="nav-globe h-4 w-4" /><span className={GROW}>Connecting</span>
        <ChevronDown className={cn("ml-auto h-4 w-4", !open && "-rotate-90")} />
      </button>
      {open && <div className="ml-5 grid gap-1 border-l border-border pl-2">
        {sections.map(({ label, to }) => <Link key={label} to={to} onClick={onNavigate}
          aria-current={active === label ? "page" : undefined} className={cn(row, "py-2", active === label && "nav-active")}>
          <span className={GROW}>{label}</span>
        </Link>)}
      </div>}
      {links.map(l => (
        <NavLink key={l.to} to={l.to} onClick={onNavigate} className={({ isActive }) => cn(row, isActive && !(l.to === "/admin" && pathname === "/admin/suggestions") && "nav-active")}>
          <l.icon className="h-4 w-4 shrink-0" /><span className={GROW}>{l.label}</span>{"pro" in l && l.pro && <ProTag className="ml-auto" />}{"count" in l && l.count > 0 && <Badge className={cn("pro" in l && l.pro ? "" : "ml-auto")} aria-label={l.to === "/quotes" ? `${l.count} new quotation responses` : `${l.count} new`}>{l.count > 99 ? "99+" : l.count}</Badge>}
        </NavLink>
      ))}
      <button type="button" onClick={() => { onNavigate?.(); onNotifications(); }} className="nav-item group flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors">
        <Bell className="h-4 w-4 shrink-0" /><span className="flex-1"><span className={GROW}>Notifications</span></span>{unread > 0 && <Badge aria-label={`${unread} unread`}>{unread > 99 ? "99+" : unread}</Badge>}
      </button>
    </nav>
  );
}

function AccountMenu() {
  const { profile, role, teamRole } = useAuth();
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const roleSwitch = useRoleSwitch();
  const signOut = async () => { await disablePush().catch(() => undefined); await supabase.auth.signOut({ scope: "local" }); navigate("/auth"); };
  return (<>
    <ProfileDialog open={profileOpen} onOpenChange={setProfileOpen} />
    <AlertDialog open={confirmSignOut} onOpenChange={setConfirmSignOut}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>Are you sure you want to sign out?</AlertDialogTitle><AlertDialogDescription>You will need to sign in again to get back to your tasks.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => void signOut()}>Sign Out</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    <DropdownMenu>
      <DropdownMenuTrigger className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Account menu">
        <UserAvatar name={profile?.name} path={profile?.avatar_url} className="h-9 w-9" fallbackClassName="text-sm" />
        {(role === "client" || role === "worker") && <CompletionRing percent={role === "worker" ? workerProfileCompletion(profile).percent : clientProfileCompletion(profile).percent} className="h-8 w-8" />}
        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{profile?.name}</span><span className="block truncate text-xs capitalize text-muted-foreground">{teamRole ? "Admin" : memberRoleLabel(role)}</span></span>
        <ChevronsUpDown className="h-4 w-4 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-56">
        <DropdownMenuLabel><p className="truncate">{profile?.name}</p><p className="truncate text-xs font-normal text-muted-foreground">{profile?.email}</p></DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => setProfileOpen(true)}><User />Profile</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => navigate("/settings")}><Settings />Settings</DropdownMenuItem>
        {roleSwitch.role && <DropdownMenuItem disabled={roleSwitch.busy} onSelect={() => void roleSwitch.run()}><Repeat />{roleSwitch.label}</DropdownMenuItem>}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => setConfirmSignOut(true)}><LogOut />Sign Out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </>);
}

/** Team-only accounts have no marketplace profile or Settings page: their account box holds 2-step sign-in and sign-out. */
function TeamAccount() {
  const { user, teamRole } = useAuth();
  const navigate = useNavigate();
  const signOut = async () => { await disablePush().catch(() => undefined); await supabase.auth.signOut({ scope: "local" }); navigate("/team-login"); };
  return <div className="space-y-2 p-2 [&_button]:w-full">
    <div className="min-w-0"><p className="truncate text-sm font-medium">{user?.email}</p><p className="truncate text-xs capitalize text-muted-foreground">{teamRole ? `${teamRole.replace("_", " ")} · Team` : "Team"}</p></div>
    <TeamSecurityButton />
    <Button variant="outline" onClick={() => void signOut()}><LogOut aria-hidden="true" />Sign out</Button>
  </div>;
}

function SidebarBody({ onNavigate, onNotifications }: { onNavigate?: () => void; onNotifications: () => void }) {
  const { role, profile, viewOnly } = useAuth();
  const pro = profile?.plan === "pro";
  return (
    <div className="flex h-full flex-col gap-6 p-4">
      <Link to={role === "worker" || viewOnly ? "/home" : "/dashboard"} onClick={onNavigate} aria-label="FrustFreeOps" className="px-2 pt-3"><span className="relative inline-block"><img src={logoFull} alt="FrustFreeOps" className="h-7" /><SantaHat className="-left-[2px] -top-[10px] h-[18px] w-[21px]" /></span></Link>
      <FestiveBells />
      <div className="flex flex-1 flex-col overflow-y-auto"><div className="my-auto p-2"><NavList onNavigate={onNavigate} onNotifications={onNotifications} /></div></div>
      {role === "client" && !pro && <Link to="/upgrade" onClick={onNavigate} className="upgrade-pro-button"><Crown className="h-4 w-4 shrink-0" aria-hidden="true" />Upgrade to Pro</Link>}
      <ThemeToggle />
      <div className="glass-panel rounded-xl p-1">{viewOnly ? <TeamAccount /> : <AccountMenu />}</div>
    </div>
  );
}

function ProfileRail() {
  const { profile, role, teamRole } = useAuth();
  if (!profile) return null;
  const verified = role === "worker" ? profile.whop_verification_status === "approved" || profile.identity_verification_status === "verified" : true;
  const percent = clientProfileCompletion(profile).percent;
  const workerCompletion = workerProfileCompletion(profile);
  const workerEditTo = workerCompletion.next ? `/settings?section=personal&focus=${workerCompletion.next.fieldId}` : "/settings?section=personal";
  const quick = role === "client"
    ? (profile.plan === "pro" ? [{ to: "/dashboard?tab=favorites", label: "Favourites", icon: Heart }] : [])
    : [{ to: "/fast", label: "Browse Dashtask", icon: Zap }, { to: "/payout-setup", label: "Payout Status", icon: Wallet }, { to: "/home", label: "Open tasks", icon: Briefcase }];
  const Pill = ({ ok, yes, no }: { ok: boolean; yes: string; no: string }) => (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium", ok ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>{ok ? <BadgeCheck className="h-3.5 w-3.5" /> : <CircleAlert className="h-3.5 w-3.5" />}{ok ? yes : no}</span>
  );
  return (
    <aside aria-label="Your profile" className="glass-rail fixed inset-y-0 right-0 z-30 hidden w-72 overflow-y-auto p-6 2xl:block">
      <div className="glass-panel rounded-xl p-5 text-center">
        <UserAvatar name={profile.name} path={profile.avatar_url} className="mx-auto h-16 w-16" fallbackClassName="text-lg" />
        <p className="mt-3 truncate font-semibold">{profile.name}</p>
        <p className="text-xs capitalize text-muted-foreground">{teamRole ? `Admin${role ? ` · ${memberRoleLabel(role)}` : ""}` : memberRoleLabel(role)}{profile.plan === "pro" ? " · Pro" : ""}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <FoundingBadge userId={profile.user_id} className="py-1" />
          {role === "worker" && <Pill ok={verified} yes="Verified" no="Not verified" />}
          {role === "client"
            ? <Link to="/settings#client-profile" className="inline-flex items-center gap-2 rounded-full bg-muted px-2 py-1 text-xs font-medium hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><CompletionRing percent={percent} className="h-8 w-8" /><span className="pr-1.5">{percent === 100 ? "Profile complete" : "Complete your profile"}</span></Link>
            : role === "worker" && <Link to={workerEditTo} className="w-full rounded-lg bg-muted px-3 py-2 text-left hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="flex items-center justify-between gap-2 text-xs font-medium"><span>Profile completion</span><span className="tabular-nums text-primary">{workerCompletion.percent}%</span></span>
              <Progress value={workerCompletion.percent} className="mt-2 h-2" aria-label={`Professional profile ${workerCompletion.percent}% complete`} />
              <span className="mt-2 block text-xs text-muted-foreground">{workerCompletion.percent === 100 ? "Profile complete" : "Complete your profile"}</span>
            </Link>}
        </div>
      </div>
      {quick.length > 0 && <div className="glass-panel mt-4 rounded-xl p-3">
        <p className="px-2 pb-2 pt-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Quick links</p>
        {quick.map(q => <Link key={q.label} to={q.to} className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm font-medium hover:bg-primary/10"><q.icon className="h-4 w-4 text-primary" />{q.label}</Link>)}
      </div>}
    </aside>
  );
}

/** `immersive` drops the profile rail and breadcrumb for full-screen workspaces such as Connecting. */
export function AppHeader({ immersive }: { immersive?: boolean } = {}) {
  const [open, setOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  useLiveUpdates();
  useNotificationToasts();
  usePushOpen();
  useDirectMessageAlerts();
  const navigate = useNavigate();
  const { profile, role, viewOnly } = useAuth();
  const home = role === "worker" || viewOnly ? "/home" : "/dashboard";
  const pro = profile?.plan === "pro";
  // Pro members get the frosted-glass workspace; the class sits on <html> so every signed-in screen shares it.
  useEffect(() => { document.documentElement.classList.toggle("pro-glass", pro); return () => document.documentElement.classList.remove("pro-glass"); }, [pro]);
  const { pathname } = useLocation();
  const cosmicEffectsAllowed = useConnectingFlags().effects;
  const [cosmosSettings] = useState(loadSettings);
  const parts = pathname.split("/").filter(Boolean);
  return (
    <>
      {!immersive && <div className="workspace-cosmic pointer-events-none fixed inset-0">
        <CosmicBackground effects={cosmicEffectsAllowed && cosmosSettings.effects} motion={!cosmosSettings.reducedMotion} />
      </div>}
      <aside className="panel-gradient glass-rail-left fixed inset-y-0 left-0 z-40 hidden w-60 shadow-sm lg:block"><SidebarBody onNotifications={() => setNotificationsOpen(true)} /></aside>
      {!immersive && <ProfileRail />}
      <FoundingCelebration />
      <div className="surface-dark sticky top-0 z-30 flex h-14 items-center gap-3 bg-background px-4 lg:hidden">
        <button type="button" onClick={() => setOpen(true)} aria-label="Open navigation" className="rounded-md p-2 hover:bg-muted"><Menu className="h-5 w-5" /></button>
        <Link to={home} aria-label="FrustFreeOps" className="relative inline-block"><img src={logoFull} alt="FrustFreeOps" className="h-6" /><SantaHat className="-left-[2px] -top-[9px] h-[15px] w-[18px]" /></Link>
        {immersive && <h1 className="ml-auto text-base min-[480px]:hidden">Connecting</h1>}
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="panel-gradient glass-rail-left w-64 p-0"><SheetTitle className="sr-only">Navigation</SheetTitle><SidebarBody onNavigate={() => setOpen(false)} onNotifications={() => setNotificationsOpen(true)} /></SheetContent>
      </Sheet>
      <Sheet open={notificationsOpen} onOpenChange={setNotificationsOpen}>
        <SheetContent side="right" className="flex w-full flex-col sm:max-w-md">
          <SheetHeader><SheetTitle>Notifications</SheetTitle><SheetDescription>Updates about your tasks, quotations, calls and payouts.</SheetDescription></SheetHeader>
          <div className="-mr-2 flex-1 overflow-y-auto pr-2">{notificationsOpen && <NotificationsList onNavigate={() => setNotificationsOpen(false)} onGoToTasks={() => { setNotificationsOpen(false); navigate(home); }} />}</div>
        </SheetContent>
      </Sheet>
      {!immersive && <nav aria-label="Breadcrumb" className="container px-6 pt-6 text-sm text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li><Link to={home} className="hover:text-foreground">Workspace</Link></li>
          {parts.map((p, i) => <li key={i} className="flex items-center gap-1.5"><span aria-hidden="true">/</span>{i === parts.length - 1 ? <span className="text-foreground">{p === 'client-tools' ? 'Client Tools' : LABELS[p] ?? "Details"}</span> : <Link to={`/${parts.slice(0, i + 1).join("/")}`} className="hover:text-foreground">{LABELS[p] ?? p}</Link>}</li>)}
        </ol>
      </nav>}
    </>
  );
}
