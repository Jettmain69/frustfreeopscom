import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ExternalLink, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/auth-context';
import { manageWhopAccount } from '@/lib/payouts';
import { toast } from '@/hooks/use-toast';

export function ManageWhopAccountButton({ disabled = false }: { disabled?: boolean }) {
  const { user, role } = useAuth();
  const navigate = useNavigate();
  const open = useMutation({
    mutationFn: async () => {
      if (!user?.email) throw new Error('Please sign in again to open your Whop account.');
      return manageWhopAccount(user.id, user.email);
    },
    onSuccess: result => {
      if (result.needs_setup) {
        toast({ title: 'Complete payout setup', description: 'Set up your Whop account from Payout details first.' });
        navigate('/payout-setup');
      } else if (result.url) window.location.assign(result.url);
    },
    onError: error => toast({ variant: 'destructive', title: 'Whop account not opened', description: error.message }),
  });
  if (!user || role !== 'worker') return null;
  return <Button type="button" variant="outline" disabled={disabled || open.isPending} onClick={() => open.mutate()}>
    {open.isPending ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ExternalLink className="h-4 w-4" aria-hidden="true" />}
    {open.isPending ? 'Opening Whop…' : 'Manage Whop account'}
  </Button>;
}