import { RotateCcw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useClientDrafts } from '@/hooks/use-client-tools';
import { NO_PICK_DRAFT_TAG, noPickDrafts, taskConfigurationSchema, type TaskConfiguration } from '@/lib/client-tools';
import { hourlyLabel } from '@/lib/hourly';
import { ToolLoading } from './ToolShared';

/** Hourly Dashtask posts nobody took within 24 hours, kept so the client can post them again (owner's rule, 12 Dec 2026). */
export function TaskDrafts({ onUse }: { onUse: (configuration: TaskConfiguration) => void }) {
  const drafts = useClientDrafts();
  const list = noPickDrafts(drafts.data ?? []);
  return (
    <section className="space-y-5 py-6" aria-label="Drafts">
      <div>
        <h2 className="text-2xl font-semibold">Drafts</h2>
        <p className="mt-1 text-sm text-muted-foreground">Hourly posts that reach their pickup window or delivery deadline without a professional are kept here. Choose a new future Deliver by time before reposting.</p>
      </div>
      <ToolLoading loading={drafts.isLoading} error={drafts.isError} />
      {!drafts.isLoading && !drafts.isError && list.length === 0 && <p className="text-sm text-muted-foreground">No drafts yet.</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {list.map(d => {
          const raw = d.configuration as unknown as TaskConfiguration;
          const parsed = taskConfigurationSchema.safeParse(d.configuration);
          return (
            <article key={d.id} className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="break-words font-semibold">{raw.title || 'Task draft'}</h3>
                <Badge variant="destructive">{NO_PICK_DRAFT_TAG}</Badge>
              </div>
              <p className="text-sm font-semibold tabular-nums">{hourlyLabel({ hourly_rate: Number(raw.hourly_rate), max_hours: Number(raw.max_hours) })}</p>
              <p className="line-clamp-3 break-words text-sm text-muted-foreground">{raw.description}</p>
              <div className="flex flex-wrap gap-2"><Badge variant="outline">{raw.category}</Badge>{(raw.tags ?? []).map(tag => <Badge key={tag} variant="secondary">{tag}</Badge>)}</div>
              <p className="text-xs text-muted-foreground">Taken down {new Date(d.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}</p>
              <Button size="sm" onClick={() => onUse(parsed.success ? parsed.data : raw)}><RotateCcw aria-hidden="true" />Reuse this post</Button>
            </article>
          );
        })}
      </div>
    </section>
  );
}
