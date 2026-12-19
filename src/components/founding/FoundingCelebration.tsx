import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { useFoundingStatus } from "@/hooks/use-community-stats";
import { cardDetails, MEMBERSHIP_PATH } from "@/lib/founding";
import { MembershipCard } from "./MembershipCard";
import { MembershipDialog } from "./MembershipActions";

const SPARKS = Array.from({ length: 14 }, (_, i) => ({ left: `${6 + ((i * 53) % 88)}%`, delay: `${((i * 0.37) % 3.4).toFixed(2)}s` }));

/**
 * One-time welcome for a new Founding Member. It opens only after the server reports an awarded, active membership
 * that has not been celebrated yet, and closing it in any way records that it was seen, so it never returns on a later sign-in.
 */
export function FoundingCelebration() {
  const { user } = useAuth();
  const { data: status } = useFoundingStatus(user?.id);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [download, setDownload] = useState(false);
  const due = Boolean(status?.member && status.code && status.celebrated === false);
  useEffect(() => { if (due) setOpen(true); }, [due]);
  if (!status?.role || !status.code) return null;
  const details = cardDetails(status, status.role);
  const seen = async () => {
    const { error } = await supabase.rpc("mark_founding_seen", { _what: "celebrated" });
    if (!error) queryClient.setQueryData(["founding-status", user?.id], { ...status, celebrated: true });
  };
  const close = (then?: () => void) => { setOpen(false); void seen(); then?.(); };
  return <>
    <Dialog open={open} onOpenChange={next => { if (!next) close(); }}>
      <DialogContent className="max-w-xl overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">{SPARKS.map((s, i) => <span key={i} className="fm-spark" style={{ left: s.left, animationDelay: s.delay }} />)}</div>
        <DialogHeader className="relative"><DialogTitle className="text-2xl">Welcome to the Founding 1,000!</DialogTitle>
          <DialogDescription>You’re officially one of the first members of FrustFreeOps. Your personalised Founding Member card is ready.</DialogDescription></DialogHeader>
        <MembershipCard details={details} status={status.status} className="relative mx-auto max-w-md" />
        <div className="relative flex flex-wrap justify-center gap-2">
          <Button onClick={() => close(() => navigate(MEMBERSHIP_PATH))}>View My Card</Button>
          <Button variant="outline" onClick={() => close(() => setDownload(true))}>Download Card</Button>
          <Button variant="ghost" onClick={() => close()}>Continue to Dashboard</Button>
        </div>
      </DialogContent>
    </Dialog>
    <MembershipDialog view={download ? "download" : null} onClose={() => setDownload(false)} details={details} status={status.status} />
  </>;
}
