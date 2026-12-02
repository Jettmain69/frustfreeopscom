import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Check, Sparkles } from 'lucide-react';
import { useAuth } from '@/contexts/auth-context';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ProUpgradeButton } from '@/components/ProUpgradeButton';
import { isProUpsellVisit, proBenefits, PRO_CHECKOUT_URL } from '@/lib/pro-upsell';
import { PRO_SUBSCRIPTION } from '@/lib/plans';

export function ProUpsellPopup() {
  const { user, profile, role, loading, refreshProfile } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const visit = useRef('');
  const eligible = isProUpsellVisit(location.pathname);
  const plan = profile?.plan;
  const userId = user?.id;

  useEffect(() => {
    if (loading || !userId || !role || plan !== 'free' || !eligible || !proBenefits(role).length) { setOpen(false); return; }
    const key = `${userId}:${location.key}`;
    if (visit.current === key) return;
    visit.current = key;
    let active = true;
    void supabase.rpc('claim_pro_upsell').then(({ data, error: e }) => {
      if (active && !e && data === true) { setError(''); setOpen(true); }
    });
    return () => { active = false; };
  }, [userId, role, plan, loading, eligible, location.key]);

  useEffect(() => {
    if (!userId || !eligible) return;
    const refresh = () => { if (document.visibilityState === 'visible') void refreshProfile(); };
    window.addEventListener('focus', refresh);
    const timer = window.setInterval(refresh, 30000);
    return () => { window.removeEventListener('focus', refresh); window.clearInterval(timer); };
  }, [userId, eligible, refreshProfile]);

  const dismiss = async () => {
    if (busy) return;
    setBusy(true); setError('');
    const { error: e } = await supabase.rpc('dismiss_pro_upsell');
    setBusy(false);
    if (e) { setError('Could not save your dismissal. Please try again.'); return; }
    setOpen(false);
  };
  if (!user || !role || plan !== 'free' || !eligible || !proBenefits(role).length) return null;
  return <Dialog open={open} onOpenChange={next => { if (!next) void dismiss(); }}>
    <DialogContent className="workspace-theme max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-lg border-border bg-card p-6 text-card-foreground sm:p-8">
      <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary/10 text-primary"><Sparkles aria-hidden="true" className="h-6 w-6" /></div>
      <DialogHeader className="text-left">
        <DialogTitle className="text-2xl">FrustFreeOps Pro</DialogTitle>
        <DialogDescription className="pt-2 text-base"><span className="text-3xl font-semibold tabular-nums text-foreground">${PRO_SUBSCRIPTION.introAmountUsd}</span> / month for your first {PRO_SUBSCRIPTION.introMonths} months, then ${PRO_SUBSCRIPTION.amountUsd} / month</DialogDescription>
      </DialogHeader>
      <ul className="space-y-3 py-3">{proBenefits(role).map(benefit => <li key={benefit} className="flex items-start gap-3 text-sm"><Check aria-hidden="true" className="h-5 w-5 shrink-0 text-primary" /><span>{benefit}</span></li>)}</ul>
      <div className="flex flex-wrap items-center gap-3"><ProUpgradeButton onCheckout={() => void dismiss()} /><Button variant="ghost" disabled={busy} onClick={() => void dismiss()}>{busy ? 'Saving…' : 'Not now'}</Button></div>
      {!PRO_CHECKOUT_URL && <p className="text-xs text-muted-foreground">Subscription checkout is not available yet.</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </DialogContent>
  </Dialog>;
}