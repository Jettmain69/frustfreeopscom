import { useState } from "react";
import { Check, Copy, Linkedin, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { linkedInShareUrl } from "@/lib/intent";

/** Copy link, the phone's own share sheet where it exists, and LinkedIn. The link holds only the public number. */
export function ShareRow({ path, title }: { path: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const url = `${window.location.origin}${path}`;
  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { window.prompt("Copy this link", url); } };
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" variant="outline" onClick={() => void copy()}>{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{copied ? "Link copied" : "Copy link"}</Button>
      {typeof navigator.share === "function" && <Button type="button" size="sm" variant="outline" onClick={() => void navigator.share({ title, url }).catch(() => undefined)}><Share2 aria-hidden="true" />Share</Button>}
      <Button asChild size="sm" variant="outline"><a href={linkedInShareUrl(url)} target="_blank" rel="noopener noreferrer"><Linkedin aria-hidden="true" />LinkedIn</a></Button>
    </div>
  );
}
