import { useEffect } from "react";
import { Link, Navigate, useLocation, useSearchParams } from "react-router-dom";
import { ArrowLeft, Bell, ChevronRight, CreditCard, EyeOff, LoaderCircle, ShieldCheck, User, UserCog } from "lucide-react";
import { AppHeader } from "@/components/app/AppHeader";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import { useAccountSettings } from "@/hooks/use-account-settings";
import { SETTINGS_SECTIONS, settingsSectionFor, type SettingsSection } from "@/lib/account-settings";
import { PersonalInfo } from "@/components/settings/PersonalInfo";
import { SecuritySettings } from "@/components/settings/SecuritySettings";
import { PrivacySettings } from "@/components/settings/PrivacySettings";
import { NotificationSettings } from "@/components/settings/NotificationSettings";
import { BillingSettings } from "@/components/settings/BillingSettings";
import { AccountManagement } from "@/components/settings/AccountManagement";
import { cn } from "@/lib/utils";

const ICONS: Record<SettingsSection, typeof User> = { personal: User, security: ShieldCheck, privacy: EyeOff, notifications: Bell, billing: CreditCard, account: UserCog };

/** Settings: a category list beside the open category on desktop; on a phone, the list first and each category as its own screen with Back. */
export default function AccountSettings() {
  const { user, profile, loading, refreshProfile } = useAuth();
  const { hash } = useLocation();
  const [params] = useSearchParams();
  const settings = useAccountSettings();
  const { data, run } = settings;
  const chosen = settingsSectionFor(params.get("section") ?? (params.has("pro") ? "billing" : null), hash);
  const shown: SettingsSection = chosen ?? "personal";

  // An email confirmed from the link in the message is copied to the profile the next time Settings opens.
  const authEmail = user?.email, profileEmail = profile?.email;
  useEffect(() => { if (authEmail && profileEmail !== undefined && profileEmail !== authEmail) void run("sync_contact").then(() => refreshProfile()).catch(() => undefined); }, [authEmail, profileEmail, run, refreshProfile]);
  // Links such as /settings#plan land on their heading once the category has rendered.
  const ready = Boolean(data);
  useEffect(() => { if (ready && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" }); }, [ready, hash, shown]);

  if (loading) return <main className="workspace-theme flex min-h-screen items-center justify-center bg-background"><LoaderCircle className="animate-spin text-primary" aria-label="Loading settings" /></main>;
  if (!user) return <Navigate to="/auth" replace />;
  const active = SETTINGS_SECTIONS.find(s => s.id === shown)!;

  return <main className="workspace-theme min-h-screen bg-background text-foreground"><AppHeader /><div className="container max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
    <Button asChild variant="ghost" size="sm" className={cn(chosen && "hidden lg:inline-flex")}><Link to="/dashboard"><ArrowLeft />Dashboard</Link></Button>
    <h1 className={cn("mt-4 text-3xl", chosen && "hidden lg:block")}>Settings</h1>
    <div className="mt-6 grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-8">
      <nav aria-label="Settings categories" className={cn("lg:sticky lg:top-6 lg:self-start", chosen ? "hidden lg:block" : "block")}>
        <ul className="space-y-1">{SETTINGS_SECTIONS.map(s => {
          const Icon = ICONS[s.id];
          const current = s.id === shown;
          return <li key={s.id}><Link to={`/settings?section=${s.id}`} aria-current={current ? "page" : undefined} className={cn("flex items-center gap-3 rounded-lg border border-transparent px-3 py-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", current ? "lg:border-primary/40 lg:bg-primary/10" : "hover:bg-muted/60", "max-lg:border-border max-lg:bg-card")}>
            <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{s.label}</span><span className="block text-xs text-muted-foreground">{s.description}</span></span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground lg:hidden" aria-hidden="true" />
          </Link></li>;
        })}</ul>
      </nav>
      <section aria-labelledby="settings-section-heading" className={cn("min-w-0", chosen ? "block" : "hidden lg:block")}>
        <Button asChild variant="ghost" size="sm" className="mb-3 lg:hidden"><Link to="/settings"><ArrowLeft />Settings</Link></Button>
        <h2 id="settings-section-heading" className="text-2xl">{active.label}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{active.description}</p>
        <div className="mt-6">
          {settings.error ? <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-5"><p className="text-sm font-medium text-destructive">Your settings could not be loaded.</p><p className="mt-1 break-words text-sm text-muted-foreground">{settings.error.message}</p><Button className="mt-3" variant="outline" size="sm" onClick={() => void settings.refresh()}>Try again</Button></div>
            : !data ? <p role="status" className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />Loading your settings…</p>
            : shown === "personal" ? <PersonalInfo data={data} run={run} />
            : shown === "security" ? <SecuritySettings data={data} />
            : shown === "privacy" ? <PrivacySettings data={data} run={run} />
            : shown === "notifications" ? <NotificationSettings data={data} run={run} />
            : shown === "billing" ? <BillingSettings data={data} run={run} />
            : <AccountManagement data={data} run={run} />}
        </div>
      </section>
    </div>
  </div></main>;
}
