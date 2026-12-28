import { useEffect, useState } from 'react';
import { PRO_PROMOTION, isProPromotionActive } from '@/lib/pro-promotion';

export function useProPromotionActive() {
  const [active, setActive] = useState(() => isProPromotionActive());
  useEffect(() => {
    let timer: number;
    const check = () => {
      window.clearTimeout(timer);
      setActive(isProPromotionActive());
      const remaining = Date.parse(PRO_PROMOTION.endsAt) - Date.now();
      if (remaining > 0) timer = window.setTimeout(check, Math.min(remaining, 86400000));
    };
    check();
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => { window.clearTimeout(timer); window.removeEventListener('focus', check); document.removeEventListener('visibilitychange', check); };
  }, []);
  return active;
}