import { Badge } from '@/components/ui/badge';
import type { Tables } from '@/integrations/supabase/types';

export function TaskStatusBadge({ status, className }: { status: Tables<'tasks'>['status']; className?: string }) {
  return <Badge variant={status} className={className}>{status.charAt(0).toUpperCase() + status.slice(1)}</Badge>;
}