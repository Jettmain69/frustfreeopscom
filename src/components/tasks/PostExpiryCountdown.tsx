import { useEffect, useRef, useState } from "react";
import { Timer } from "lucide-react";
import { formatPostCountdown } from "@/lib/tasks";

export function PostExpiryCountdown({ expiresAt, onExpire }: { expiresAt: string; onExpire: () => void }) {
  const [now, setNow] = useState(Date.now);
  const expired = useRef(false);
  const callback = useRef(onExpire);
  callback.current = onExpire;
  const remaining = new Date(expiresAt).getTime() - now;
  useEffect(() => {
    expired.current = false;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);
  useEffect(() => {
    if (remaining <= 0 && !expired.current) {
      expired.current = true;
      callback.current();
    }
  }, [remaining]);
  return <span className="inline-flex items-center gap-1.5 font-mono text-sm tabular-nums text-primary" aria-label="Post expires in">
    <Timer className="h-4 w-4" aria-hidden="true" />{formatPostCountdown(remaining)}
  </span>;
}