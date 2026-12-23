import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, BarChart3, CalendarClock, ClipboardList, FileText, History, Heart, Check, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ProTag } from '@/components/ProTag';
import { useAuth } from '@/contexts/auth-context';
import { useClientToolsSummary, useSpending } from '@/hooks/use-client-tools';
import { money } from '@/lib/currency';
import { startWhopCheckout } from '@/lib/checkout';
import { PRO_PRICE_LABEL } from '@/lib/plans';
import { proBenefits } from '@/lib/pro-upsell';

export function TaskTemplatesButton() {
  const { profile, loading } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const upgrade = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const url = await startWhopCheckout({ kind: 'pro' });
      window.location.assign(url);
    } catch {
      setError('Checkout could not be opened. Please try again.');
      setBusy(false);
    }
  };
  return (
    <>
      <Button className="edge-glow" disabled={loading || !profile} onClick={() => {
        if (profile?.plan === 'pro') navigate('/client-tools?tool=templates');
        else { setError(''); setOpen(true); }
      }}>
        <ClipboardList aria-hidden="true" /> Task Templates {profile?.plan !== 'pro' && <ProTag className="border border-primary-foreground/40" />}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="workspace-theme max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-lg border-border bg-card text-card-foreground">
          <Sparkles aria-hidden="true" className="h-7 w-7 text-primary" />
          <DialogHeader className="text-left">
            <DialogTitle className="text-2xl">Upgrade to Pro</DialogTitle>
            <DialogDescription>Unlock Task Templates with Client Pro for {PRO_PRICE_LABEL}.</DialogDescription>
          </DialogHeader>
          <ul className="space-y-3">{proBenefits('client').map(benefit => (
            <li key={benefit} className="flex items-start gap-3 text-sm"><Check aria-hidden="true" className="h-5 w-5 shrink-0 text-primary" /><span>{benefit}</span></li>
          ))}</ul>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex flex-wrap gap-3">
            <Button disabled={busy} onClick={() => void upgrade()}>{busy ? 'Opening checkout…' : 'Upgrade to Pro'}<ArrowUpRight aria-hidden="true" /></Button>
            <Button variant="ghost" disabled={busy} onClick={() => setOpen(false)}>Not now</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ClientTools() {
  const query = useClientToolsSummary();
  const spending = useSpending();
  const { profile } = useAuth();
  // A Pro member has already unlocked these tools, so the Pro marker would only repeat what they know.
  const isPro = profile?.plan === 'pro';
  const month = new Date().toISOString().slice(0, 7);
  const monthTotal = (spending.data ?? []).filter(r => r.currency === 'USD' && r.at.slice(0, 7) === month).reduce((s, r) => s + Number(r.amount), 0);
  const cards = [
    { name: 'Saved Templates', icon: ClipboardList, to: '/client-tools?tool=templates', value: query.data?.templates, label: 'saved templates', pro: true },
    { name: 'Recurring Tasks', icon: CalendarClock, to: '/client-tools?tool=recurring', value: query.data?.schedules, label: 'active schedules', pro: true },
    { name: 'Spending Insights', icon: BarChart3, to: '/client-tools?tool=spending', value: spending.data ? money(monthTotal) : undefined, label: 'this month', pro: true },
    { name: 'Activity Centre', icon: History, to: '/client-tools?tool=activity', value: query.data?.activity, label: 'events this week', pro: false },
    { name: 'Drafts', icon: FileText, to: '/client-tools?tool=drafts', value: query.data?.no_picks, label: 'unpicked posts to re-use', pro: false },
    { name: 'Preferred Workers', icon: Heart, to: '/client-tools?tool=preferred', value: query.data?.preferred, label: 'saved workers', pro: true },
  ];
  return (
    <section className="border-b border-border py-6" aria-labelledby="client-tools-heading">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 id="client-tools-heading" className="text-xl font-semibold">Your tools</h2><TaskTemplatesButton /></div>
      {query.isError && <p role="alert" className="mb-3 text-sm text-destructive">Tool counts could not be loaded.</p>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map(c => (
          <Button asChild key={c.name} variant="outline" className="h-auto min-w-0 justify-start whitespace-normal bg-card p-4 text-left">
            <Link to={c.to}>
              <div className="w-full min-w-0">
                <div className="flex items-center justify-between gap-2"><c.icon className="h-5 w-5 text-primary" />{c.pro && !isPro ? <ProTag /> : <ArrowUpRight className="h-4 w-4 text-muted-foreground" />}</div>
                <p className="mt-3 break-words font-semibold">{c.name}</p>
                <p className="mt-1 text-xs font-normal text-muted-foreground"><span className="font-semibold tabular-nums text-foreground">{c.value ?? '—'}</span> {c.label}</p>
              </div>
            </Link>
          </Button>
        ))}
      </div>
    </section>
  );
}
