import { Link } from 'react-router-dom';
import { ArrowUpRight, BarChart3, CalendarClock, ClipboardList, History, Heart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProTag } from '@/components/ProTag';
import { useClientToolsSummary, useSpending } from '@/hooks/use-client-tools';
import { money } from '@/lib/currency';

export function TaskTemplatesCard() {
  const query = useClientToolsSummary();
  return (
    <Button asChild variant="outline" className="h-auto min-w-0 justify-start whitespace-normal bg-card p-4 text-left sm:w-52">
      <Link to="/dashboard?tool=templates">
        <div className="w-full min-w-0">
          <div className="flex items-center justify-between gap-2"><ClipboardList className="h-5 w-5 text-primary" /><ProTag /></div>
          <p className="mt-3 break-words font-semibold">Task Templates</p>
          <p className="mt-1 text-xs font-normal text-muted-foreground"><span className="font-semibold tabular-nums text-foreground">{query.data?.templates ?? '—'}</span> saved templates</p>
        </div>
      </Link>
    </Button>
  );
}

export function ClientTools() {
  const query = useClientToolsSummary();
  const spending = useSpending();
  const month = new Date().toISOString().slice(0, 7);
  const monthTotal = (spending.data ?? []).filter(r => r.currency === 'USD' && r.at.slice(0, 7) === month).reduce((s, r) => s + Number(r.amount), 0);
  const cards = [
    { name: 'Recurring Tasks', icon: CalendarClock, to: '/dashboard?tool=recurring', value: query.data?.schedules, label: 'active schedules', pro: true },
    { name: 'Spending Insights', icon: BarChart3, to: '/dashboard?tool=spending', value: spending.data ? money(monthTotal) : undefined, label: 'this month', pro: true },
    { name: 'Activity Centre', icon: History, to: '/dashboard?tab=activity', value: query.data?.activity, label: 'events this week', pro: false },
    { name: 'Preferred Workers', icon: Heart, to: '/dashboard?tab=favorites&view=preferred', value: query.data?.preferred, label: 'saved workers', pro: true },
  ];
  return (
    <section className="border-b border-border py-6" aria-labelledby="client-tools-heading">
      <h2 id="client-tools-heading" className="mb-4 text-xl font-semibold">Client Tools</h2>
      {query.isError && <p role="alert" className="mb-3 text-sm text-destructive">Tool counts could not be loaded.</p>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(c => (
          <Button asChild key={c.name} variant="outline" className="h-auto min-w-0 justify-start whitespace-normal bg-card p-4 text-left">
            <Link to={c.to}>
              <div className="w-full min-w-0">
                <div className="flex items-center justify-between gap-2"><c.icon className="h-5 w-5 text-primary" />{c.pro ? <ProTag /> : <ArrowUpRight className="h-4 w-4 text-muted-foreground" />}</div>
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
