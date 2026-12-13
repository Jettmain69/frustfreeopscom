import { Link } from 'react-router-dom';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useTemplates } from '@/hooks/use-client-tools';
import { taskConfigurationSchema, type TaskConfiguration } from '@/lib/client-tools';

/** Lets a Pro client start a new post from one of their saved templates; picking one fills the form, nothing is posted or charged. */
export function SavedTemplatePicker({ onPick }: { onPick: (configuration: TaskConfiguration) => void }) {
  const query = useTemplates();
  const usable = (query.data ?? []).flatMap(t => { const c = taskConfigurationSchema.safeParse(t.configuration); return c.success ? [{ id: t.id, name: t.name, configuration: c.data }] : []; });
  if (query.isLoading) return null;
  if (query.isError) return <p role="alert" className="text-sm text-destructive">Your saved templates could not be loaded.</p>;
  if (!usable.length) return <p className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">No saved templates yet. Fill in a task and choose Save as Template, or create one in <Link to="/client-tools?tool=templates" className="font-medium text-primary underline-offset-4 hover:underline">Saved Templates</Link>.</p>;
  return <div className="space-y-2">
    <Label htmlFor="saved-template">Start from a saved template</Label>
    <Select value="" onValueChange={id => { const t = usable.find(u => u.id === id); if (t) onPick(t.configuration); }}>
      <SelectTrigger id="saved-template"><SelectValue placeholder="Choose a saved template" /></SelectTrigger>
      <SelectContent>{usable.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
    </Select>
  </div>;
}
