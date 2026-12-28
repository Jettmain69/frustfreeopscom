import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { Eye, LoaderCircle } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { AppHeader } from "./AppHeader";

/** `aside` sits at the top right of the page heading on wide screens and below it on narrow ones. */
export function AppLayout({ title, eyebrow, description, children, adminOnly, aside }: { title: string; eyebrow?: string; description?: string; children: ReactNode; adminOnly?: boolean; aside?: ReactNode }) {
  const { user, loading, teamRole, viewOnly } = useAuth();
  if (loading) return <main className="workspace-theme flex min-h-screen items-center justify-center bg-background"><LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading" /></main>;
  if (!user) return <Navigate to="/auth" replace />;
  if (adminOnly && !teamRole) return <Navigate to="/home" replace />;
  return (
    <main className="workspace-theme app-gradient min-h-screen text-foreground">
      <AppHeader />
      <section className="container px-6 pb-16 pt-10">
        <div className="flex flex-col gap-5 border-b border-border pb-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
          {eyebrow && <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-card/60 px-3 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur"><span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />{eyebrow}</p>}
          <h1 className="text-3xl sm:text-4xl">{title}</h1>
          {description && <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>}
          </div>
          {aside}
        </div>
        {viewOnly && !adminOnly && <p role="note" className="mt-6 flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/5 px-4 py-3 text-sm"><Eye className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />View only. Team accounts can browse this section but cannot change anything here.</p>}
        <div className="mt-6">{children}</div>
      </section>
    </main>
  );
}
