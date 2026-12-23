import { MemberPanels } from "@/components/app/MemberPanels";
import { PasswordChange } from "@/components/app/Credentials";
import { ClientMethods } from "@/components/app/AuthorizePaymentMethod";
import { FoundingMembership } from "@/components/founding/FoundingMembership";
import { TrackRecord } from "@/components/app/TrackRecord";
import { SubscriptionSettings } from "@/components/app/SubscriptionSettings";
import { TwoFactorSettings } from "@/components/app/TwoFactorSettings";
import { PushSettings } from "@/components/app/PushSettings";
import { LoginSessionsSettings } from "@/components/app/LoginSessionsSettings";
import { AppHeader } from "@/components/app/AppHeader";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ArrowLeft, LoaderCircle, ShieldCheck } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { workerPayoutVerified } from "@/lib/payouts";
import { ProfessionalProfileForm } from "@/components/app/ProfessionalProfileForm";
import { AvatarUpload } from "@/components/app/UserAvatar";
import { ClientProfileForm } from "@/components/app/ClientProfileForm";
import { useEffect } from "react";

export default function AccountSettings() {
  const { user, profile, role, loading } = useAuth();
  const { hash } = useLocation();
  const panels = {
    personal: "Personal Information",
    security: "Login & Security",
    privacy: "Privacy & Visibility",
    notifications: "Notifications",
    billing: "Payment & Billing",
    account: "Account Management",
  };
  const key = hash.slice(1);
  const panel =
    key.startsWith("pp-") || key === "client-profile"
      ? "personal"
      : key === "plan"
        ? "billing"
        : key === "login-sessions"
          ? "security"
          : key;
  const title = Object.entries(panels).find(([k]) => k === panel)?.[1];
  const ready = !loading && Boolean(profile);
  // Links such as /settings#client-profile land on their section once the page has rendered.
  useEffect(() => {
    if (ready) {
      const target = document.getElementById(key);
      if (key.startsWith("pp-")) target?.focus();
      if (target) target.scrollIntoView({ block: "center" });
      else window.scrollTo(0, 0);
    }
  }, [ready, key]);
  if (loading)
    return (
      <main className="workspace-theme flex min-h-screen items-center justify-center bg-background">
        <LoaderCircle className="animate-spin text-primary" aria-label="Loading account settings" />
      </main>
    );
  if (!user) return <Navigate to="/auth" replace />;
  const verified = workerPayoutVerified(profile);
  return (
    <main className="workspace-theme min-h-screen bg-background text-foreground">
      <AppHeader />
      <div className="container max-w-3xl px-4 py-10 sm:px-6">
        <Button asChild variant="ghost" size="sm">
          <Link to={title ? "/settings" : "/dashboard"}>
            <ArrowLeft />
            {title ? "Back to settings" : "Dashboard"}
          </Link>
        </Button>
        <h1 className="mt-6 text-3xl">{title ?? "Account settings"}</h1>
        {!title && (
          <>
            <nav aria-label="Account settings" className="mt-6 grid gap-3 sm:grid-cols-2">
              {Object.entries(panels).map(([id, label]) => (
                <Link
                  key={id}
                  className="rounded-lg border bg-card p-4 font-medium hover:border-primary focus-visible:ring-2 focus-visible:ring-primary"
                  to={"/settings#" + id}
                >
                  {label} →
                </Link>
              ))}
            </nav>
            <FoundingMembership />
            <TrackRecord />
          </>
        )}
        {title && <MemberPanels key={panel} panel={panel} />}
        {panel === "personal" && (
          <>
            <section className="mt-8 border-y border-border py-6" aria-labelledby="picture-heading">
              <h2 id="picture-heading" className="text-xl font-semibold">
                Profile picture
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {role === "worker"
                  ? "Clients see this picture when they review your interest in a task."
                  : "Shown on your account across the workspace."}
              </p>
              <AvatarUpload className="mt-4" />
            </section>
            {role === "client" && profile && <ClientProfileForm key={profile.user_id} />}
            {role === "worker" && profile && <ProfessionalProfileForm key={profile.user_id} />}
          </>
        )}
        {panel === "security" && (
          <>
            <PasswordChange />
            <TwoFactorSettings />
            <LoginSessionsSettings />
          </>
        )}
        {panel === "notifications" && <PushSettings />}
        {panel === "billing" && (
          <>
            {role === "client" ? (
              <>
                <ClientMethods />
                <SubscriptionSettings />
              </>
            ) : (
              <Button asChild>
                <Link to="/wallet">Wallet, withdrawals and history</Link>
              </Button>
            )}
            {role === "worker" && (
              <section className="mt-8 border-y border-border py-6" aria-labelledby="verification-heading">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 id="verification-heading" className="text-xl font-semibold">
                    Payout verification
                  </h2>
                  <Badge variant={verified ? "default" : "outline"}>
                    <ShieldCheck className="mr-1 h-4 w-4" />
                    {verified ? "Verified" : "Not verified"}
                  </Badge>
                </div>
                <p className="mt-4 text-sm text-muted-foreground">
                  {verified
                    ? "Your Whop payout verification is approved."
                    : "Add your payout details and link your bank account to take tasks and receive funds."}
                </p>
                <Button asChild className="mt-4" variant="outline">
                  <Link to="/payout-setup">
                    {verified ? "View verification" : "Complete Payout Verification"}
                  </Link>
                </Button>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
