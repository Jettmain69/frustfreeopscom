import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TaskChat } from './TaskChat';
import { money } from '@/lib/currency';
import { canDecideNegotiation, canMessageNegotiation, type Negotiation } from '@/lib/negotiations';
import { supabase } from '@/integrations/supabase/client';

export function NegotiationPanel({ negotiation: n, userId, onChanged }: { negotiation: Negotiation; userId: string; onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const decide = async (accept: boolean) => {
    setBusy(true); setError('');
    const result = await supabase.rpc('decide_task_negotiation', { _negotiation_id: n.id, _accept: accept });
    if (result.error) setError(result.error.message);
    await onChanged(); setBusy(false);
  };
  return <div className="space-y-5">
    <div className="space-y-2 border-b border-border pb-4">
      <p className="text-sm font-semibold">Worker: {n.worker_name} · {money(n.price)}</p>
      <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{n.description}</p>
      {n.deadline && <p className="text-xs text-muted-foreground">Deadline: {new Date(n.deadline).toLocaleString()}</p>}
    </div>
    {n.status === 'active' && <p className="text-sm text-muted-foreground">{n.client_id === userId ? 'This worker wants your task. Accept to assign it and start their work timer, or decline to reopen it.' : 'Waiting for the client to accept or decline. There is no time limit.'}</p>}
    {n.status === 'declined' && <p className="text-sm text-muted-foreground">Worker declined · Conversation closed</p>}
    {n.status === 'accepted' && <p className="text-sm font-medium text-primary">Worker accepted</p>}
    <TaskChat key={n.id} taskId={n.task_id} negotiationId={n.id} canSend={canMessageNegotiation(n, userId)} />
    {canDecideNegotiation(n, userId) && <div className="flex flex-wrap gap-3 border-t border-border pt-4">
      <Button disabled={busy} onClick={() => void decide(true)}><Check />Accept Worker</Button>
      <Button disabled={busy} variant="outline" onClick={() => void decide(false)}><X />Decline Worker</Button>
    </div>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}