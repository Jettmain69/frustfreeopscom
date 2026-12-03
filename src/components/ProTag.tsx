import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

/** Glowing "Pro" marker for anything that needs the Pro plan; the glow lives in .pro-tag (index.css). */
export function ProTag({ className }: { className?: string }) {
  return <span className={cn("pro-tag", className)}><Sparkles className="h-3 w-3" aria-hidden="true" />Pro</span>;
}
