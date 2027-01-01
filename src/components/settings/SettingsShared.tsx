import { professionalWording } from "@/lib/member-wording";
import type { ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** One titled block inside a Settings category. */
export function SettingsCard({ id, title, description, badge, children, className }: { id?: string; title: string; description?: ReactNode; badge?: ReactNode; children: ReactNode; className?: string }) {
  return <section id={id} aria-labelledby={id ? `${id}-heading` : undefined} className={cn("scroll-mt-24 rounded-lg border border-border bg-card p-5 sm:p-6", className)}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0"><h3 id={id ? `${id}-heading` : undefined} className="text-lg font-semibold">{title}</h3>{description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}</div>
      {badge}
    </div>
    <div className="mt-4">{children}</div>
  </section>;
}

/** Save Changes, Cancel and Reset. Cancel discards the edits and leaves the form; Reset puts the last saved values back and stays. */
export function FormActions({ busy, dirty, onCancel, onReset, saveLabel = "Save Changes" }: { busy: boolean; dirty: boolean; onCancel: () => void; onReset: () => void; saveLabel?: string }) {
  return <div className="flex flex-wrap gap-2 pt-1">
    <Button type="submit" disabled={busy || !dirty}>{busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}{busy ? "Saving…" : saveLabel}</Button>
    <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>Cancel</Button>
    <Button type="button" variant="ghost" disabled={busy || !dirty} onClick={onReset}>Reset</Button>
  </div>;
}

export const FormError = ({ children }: { children?: ReactNode }) => children ? <p role="alert" className="text-sm text-destructive">{children}</p> : null;
export const Row = ({ label, children }: { label: string; children: ReactNode }) => <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 text-sm"><dt className="text-muted-foreground">{label}</dt><dd className="min-w-0 break-words font-medium">{children}</dd></div>;
export const errorMessage = (e: unknown, fallback = "That could not be saved. Please try again.") => (e instanceof Error && e.message ? professionalWording(e.message) : fallback);
