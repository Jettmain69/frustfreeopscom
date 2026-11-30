import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

export function CompletionApproval({ taskId, title, onDone, onClose }: { taskId: string; title: string; onDone: () => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const approve = async (rehire: boolean) => {
    setBusy(true); setError('');
    const { error } = await supabase.rpc('approve_task_completion', { _task_id: taskId, _would_rehire: rehire });
    setBusy(false);
    if (error) { setError('Approval could not be saved. Refresh and try again.'); return; }
    toast({ title: 'Work approved', description: 'Net earnings have been credited to the worker’s wallet.' });
    onDone();
  };
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}><DialogContent>
    <DialogHeader><DialogTitle>Would you hire this worker again?</DialogTitle><DialogDescription>Approve completed work for “{title}”.</DialogDescription></DialogHeader>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex gap-3"><Button disabled={busy} onClick={() => void approve(true)}>Yes</Button><Button variant="outline" disabled={busy} onClick={() => void approve(false)}>No</Button><Button variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button></div>
  </DialogContent></Dialog>;
}