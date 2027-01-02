import { useEffect } from 'react';
import { useAuth } from '@/contexts/auth-context';
import { supabase } from '@/integrations/supabase/client';
import { campaignLabel, trackingAllowed } from '@/lib/funnel';

export function labels(search: string, referrer: string) {
  const q = new URLSearchParams(search),
    tags: Record<string, string> = {};
  for (const k of ['source', 'medium', 'campaign', 'content', 'term']) {
    const value = campaignLabel(q.get('utm_' + k));
    if (value) tags[k] = value;
  }
  if (!tags.source) {
    const host = referrer ? new URL(referrer).hostname : '';
    tags.source = !host
      ? Object.keys(tags).length
        ? 'other'
        : 'direct'
      : /^(www\.)?(google\.com|bing\.com|duckduckgo\.com)$/.test(host)
        ? 'organic'
        : ['instagram', 'linkedin', 'x', 'twitter', 'whatsapp'].find(
            (n) => host === n + '.com' || host.endsWith('.' + n + '.com'),
          ) || 'other';
  }
  return tags;
}
export function Visit() {
  const { user, loading, teamRole } = useAuth();
  useEffect(() => {
    try {
      if (
        loading ||
        teamRole ||
        !trackingAllowed() ||
        /^\/(admin|team-login|reset-password)/.test(location.pathname)
      )
        return;
      const v = localStorage.getItem('ffo-visitor') || crypto.randomUUID();
      localStorage.setItem('ffo-visitor', v);
      void (supabase.rpc as unknown as (name: 'growth_visit', args: { v: string; labels: ReturnType<typeof labels> }) => PromiseLike<unknown>)('growth_visit', {
        v,
        labels: labels(location.search, document.referrer),
      }).then(
        () => {},
        () => {},
      );
    } catch {
      /* Storage and measurement are optional. */
    }
  }, [loading, user?.id, teamRole]);
  return null;
}
