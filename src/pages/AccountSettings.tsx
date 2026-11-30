import { ThemeToggle } from "@/components/app/ThemeToggle";
import { AppHeader } from '@/components/app/AppHeader';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, LoaderCircle, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/contexts/auth-context';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PRO_SUBSCRIPTION } from '@/lib/plans';
import { money } from '@/lib/currency';
import { ProUpgradeButton } from '@/components/ProUpgradeButton';
import { proBenefits, PRO_CHECKOUT_URL } from '@/lib/pro-upsell';
import { workerPayoutVerified } from '@/lib/payouts';
import { ProfessionalProfileForm } from '@/components/app/ProfessionalProfileForm';

export default function AccountSettings() {
  const { user, profile, role, loading } = useAuth();
  if (loading) return <main className="workspace-theme flex min-h-screen items-center justify-center bg-background"><LoaderCircle className="animate-spin text-primary" aria-label="Loading account settings" /></main>;
  if (!user) return <Navigate to="/auth" replace />;
  const verified = workerPayoutVerified(profile);
  return <main className="workspace-theme min-h-screen bg-background text-foreground"><AppHeader /><div className="container max-w-3xl px-4 py-10 sm:px-6">
    <Button asChild variant="ghost" size="sm"><Link to="/dashboard"><ArrowLeft />Dashboard</Link></Button>
    <h1 className="mt-6 text-3xl">Account settings</h1>
    <section className="mt-8 border-y border-border py-6" aria-labelledby="appearance-heading"><h2 id="appearance-heading" className="text-xl font-semibold">Appearance</h2><p className="mt-2 text-sm text-muted-foreground">Choose light, dark, or match your device.</p><ThemeToggle className="mt-4 max-w-sm" /></section>
    <section id="plan" className="mt-8 border-y border-border py-6"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Plan</h2><Badge variant={profile?.plan === 'pro' ? 'default' : 'outline'}>{profile?.plan === 'pro' ? 'Pro' : 'Free'}</Badge></div><p className="mt-4 text-lg font-semibold">Pro · {money(PRO_SUBSCRIPTION.amountUsd)} / {PRO_SUBSCRIPTION.interval}</p>{profile?.plan === 'pro' ? <p className="mt-2 text-sm text-muted-foreground">Pro access active</p> : <div className="mt-4 space-y-3 text-sm text-muted-foreground">{role && <ul className="list-inside list-disc space-y-2">{proBenefits(role).map(benefit => <li key={benefit}>{benefit}</li>)}</ul>}<ProUpgradeButton />{!PRO_CHECKOUT_URL && <p>Subscription checkout is not available yet.</p>}</div>}</section>
    {role === 'worker' && profile && <ProfessionalProfileForm key={profile.user_id} />}
    {role === 'worker' && <section className="mt-8 border-y border-border py-6" aria-labelledby="verification-heading">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="verification-heading" className="text-xl font-semibold">Payout verification</h2><Badge variant={verified ? 'default' : 'outline'}><ShieldCheck className="mr-1 h-4 w-4" />{verified ? 'Verified' : 'Not verified'}</Badge></div>
      <p className="mt-4 text-sm text-muted-foreground">{verified ? 'Your Whop payout verification is approved.' : 'Complete automated payout verification to start taking tasks.'}</p>
      <Button asChild className="mt-4" variant="outline"><Link to="/payout-setup">{verified ? 'View verification' : 'Complete Payout Verification'}</Link></Button>
    </section>}
  </div></main>;
}
