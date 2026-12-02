import { useState } from 'react';
import { Ban, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

/** One click to revoke a member's access, or restore it. The server checks staff rights and protects the owner. */
export function AccessButton({ userId, label, revoked, disabled, onDone }: { userId: string; label: string; revoked: boolean; disabled?: boolean; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const change = async () => {
    if (!revoked && !window.confirm(`Revoke access for ${label}? They will be locked out of the platform until you restore it.`)) return;
    setBusy(true);
    const { error } = await supabase.rpc('admin_set_user_access', { _user_id: userId, _revoked: !revoked });
    setBusy(false);
    if (error) { toast({ variant: 'destructive', title: 'Access could not be changed', description: error.message }); return; }
    toast({ title: revoked ? 'Access restored' : 'Access revoked' });
    onDone();
  };
  return <Button size="sm" variant={revoked ? 'outline' : 'destructive'} disabled={disabled || busy} onClick={() => void change()}>{revoked ? <Undo2 className="h-4 w-4" aria-hidden="true" /> : <Ban className="h-4 w-4" aria-hidden="true" />}{revoked ? 'Restore Access' : 'Revoke Access'}</Button>;
}
