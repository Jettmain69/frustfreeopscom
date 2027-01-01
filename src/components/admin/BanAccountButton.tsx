import { professionalWording } from "@/lib/member-wording";
import { useState } from 'react';
import { UserX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { BAN_REASON_MAX, banReasonError } from '@/lib/admin-users';

/** Bans a member after a confirmation step with a required reason. The server checks staff rights, protects the owner and logs it. */
export function BanAccountButton({ userId, label, disabled, onDone }: { userId: string; label: string; disabled?: boolean; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const ban = async () => {
    const invalid = banReasonError(reason);
    if (invalid) { setError(invalid); return; }
    setBusy(true); setError('');
    const { error: failed } = await supabase.rpc('admin_ban_user', { _user_id: userId, _reason: reason.trim() });
    setBusy(false);
    if (failed) { setError(failed.message); return; }
    toast({ title: 'Account banned', description: 'The ban and its reason are in the Activity Log.' });
    setOpen(false); setReason('');
    onDone();
  };
  return <>
    <Button size="sm" variant="destructive" disabled={disabled} onClick={() => { setError(''); setOpen(true); }}><UserX className="h-4 w-4" aria-hidden="true" />Ban / Delete Account</Button>
    <Dialog open={open} onOpenChange={next => { if (!busy) setOpen(next); }}>
      <DialogContent className="workspace-theme border-border bg-card text-card-foreground">
        <DialogHeader>
          <DialogTitle>Ban this account?</DialogTitle>
          <DialogDescription className="break-words">{label} will be locked out of FrustFreeOps and marked as banned. Their tasks, payments and dispute records are kept. The ban is recorded in the Activity Log with your reason.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor={`ban-reason-${userId}`}>Reason for the ban</Label>
          <Textarea id={`ban-reason-${userId}`} value={reason} maxLength={BAN_REASON_MAX} rows={4} placeholder="What did this member do?" onChange={e => { setReason(e.target.value); setError(''); }} />
          {error && <p role="alert" className="text-sm text-destructive">{professionalWording(error)}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="destructive" disabled={busy} onClick={() => void ban()}>Ban account</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
