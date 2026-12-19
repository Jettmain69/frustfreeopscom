import { useEffect, useState } from "react";
import { Copy, Download, Linkedin, Maximize2, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { deliverFile } from "@/lib/downloads";
import { SHARE_TEXT, SHARE_URL, type CardDetails, type MembershipStatus } from "@/lib/founding";
import { CARD_IMAGE, renderCardPng } from "@/lib/founding-card-image";
import { MembershipCard } from "./MembershipCard";

export type CardView = "view" | "download" | "share" | null;
const LINKEDIN = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(SHARE_URL)}`;

/** The card image is made when a dialog opens, so the Download click itself only hands over a finished file. */
function useCardImage(details: CardDetails, wanted: boolean) {
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!wanted) return;
    let url = "", gone = false;
    setFailed(false); setImage(null);
    renderCardPng(details).then(blob => { if (gone) return; url = URL.createObjectURL(blob); setImage({ blob, url }); }).catch(() => { if (!gone) setFailed(true); });
    return () => { gone = true; if (url) URL.revokeObjectURL(url); };
  }, [wanted, details.name, details.code, details.role, details.since]); // eslint-disable-line react-hooks/exhaustive-deps
  return { image, failed };
}

/** Full card, download preview and sharing for a membership holder. Nothing is ever posted for the member: every share is their own click. */
export function MembershipDialog({ view, onClose, details, status, awardedOn }: { view: CardView; onClose: () => void; details: CardDetails; status?: MembershipStatus | null; awardedOn?: string | null }) {
  const { image, failed } = useCardImage(details, view === "download" || view === "share");
  const filename = `frustfreeops-founding-member-${details.code}.png`;
  const download = () => { if (image) void deliverFile(image.blob, filename); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(SHARE_TEXT); toast({ title: "Sharing text copied" }); }
    catch { toast({ variant: "destructive", title: "Could not copy", description: "Select the text and copy it yourself." }); }
  };
  const nativeShare = async () => {
    const file = image ? new File([image.blob], filename, { type: "image/png" }) : null;
    try { await navigator.share(file && navigator.canShare?.({ files: [file] }) ? { text: SHARE_TEXT, files: [file] } : { text: SHARE_TEXT, url: SHARE_URL }); }
    catch { /* closed by the member */ }
  };
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const preview = failed ? <p role="alert" className="text-sm text-destructive">The card image could not be created in this browser.</p>
    : image ? <img src={image.url} width={CARD_IMAGE.width} height={CARD_IMAGE.height} alt={`Membership card of ${details.name}, ${details.code}`} className="h-auto w-full rounded-lg border border-border" />
    : <div role="status" className="flex aspect-[1.6] w-full items-center justify-center rounded-lg border border-border text-sm text-muted-foreground">Preparing your card…</div>;
  return (
    <Dialog open={view !== null} onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className={view === "view" ? "max-w-3xl" : "max-w-xl"}>
        {view === "view" && <>
          <DialogHeader><DialogTitle>Your Founding Member card</DialogTitle><DialogDescription>Click or tap the card to see your benefits.</DialogDescription></DialogHeader>
          <MembershipCard details={details} status={status} awardedOn={awardedOn} className="mx-auto max-w-2xl" />
        </>}
        {view === "download" && <>
          <DialogHeader><DialogTitle>Download your card</DialogTitle><DialogDescription>A {CARD_IMAGE.width} × {CARD_IMAGE.height} image with your name, role, membership number and month of award. Nothing else about your account is included.</DialogDescription></DialogHeader>
          {preview}
          <Button disabled={!image} onClick={download}><Download className="h-4 w-4" aria-hidden="true" />Download image</Button>
        </>}
        {view === "share" && <>
          <DialogHeader><DialogTitle>Share your membership</DialogTitle><DialogDescription>Nothing is posted for you. Choose where to share it yourself.</DialogDescription></DialogHeader>
          {preview}
          <p className="whitespace-pre-line rounded-md border border-border bg-muted/40 p-3 text-sm">{SHARE_TEXT}</p>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline"><a href={LINKEDIN} target="_blank" rel="noopener noreferrer"><Linkedin className="h-4 w-4" aria-hidden="true" />LinkedIn</a></Button>
            {canShare && <Button variant="outline" onClick={() => void nativeShare()}><Share2 className="h-4 w-4" aria-hidden="true" />Share…</Button>}
            <Button variant="outline" onClick={() => void copy()}><Copy className="h-4 w-4" aria-hidden="true" />Copy text</Button>
            <Button variant="outline" disabled={!image} onClick={download}><Download className="h-4 w-4" aria-hidden="true" />Download image</Button>
          </div>
        </>}
      </DialogContent>
    </Dialog>
  );
}

export function MembershipButtons({ onOpen, className }: { onOpen: (view: Exclude<CardView, null>) => void; className?: string }) {
  return <div className={className ?? "flex flex-wrap gap-2"}>
    <Button variant="outline" onClick={() => onOpen("view")}><Maximize2 className="h-4 w-4" aria-hidden="true" />View Full Card</Button>
    <Button variant="outline" onClick={() => onOpen("download")}><Download className="h-4 w-4" aria-hidden="true" />Download Card</Button>
    <Button variant="outline" onClick={() => onOpen("share")}><Share2 className="h-4 w-4" aria-hidden="true" />Share Membership</Button>
  </div>;
}
