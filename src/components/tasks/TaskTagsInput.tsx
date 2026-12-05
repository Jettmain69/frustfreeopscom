import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';

const MAX_TAGS = 20;

/** `suggestions` are offered as one-click tags under the box. */
export function TaskTagsInput({ value, onChange, suggestions = [] }: { value: string[]; onChange: (tags: string[]) => void; suggestions?: string[] }) {
  const [draft, setDraft] = useState('');
  const full = value.length >= MAX_TAGS;
  const addTag = (raw: string) => {
    const tag = raw.trim();
    if (!tag || full) return;
    if (!value.some(t => t.toLowerCase() === tag.toLowerCase())) onChange([...value, tag]);
  };
  const add = () => { addTag(draft); setDraft(''); };
  const offered = suggestions.filter(s => !value.some(t => t.toLowerCase() === s.toLowerCase()));
  return <div className="space-y-2">
    <Label htmlFor="task-tags">Skill tags (optional)</Label>
    <div className="flex gap-2"><Input id="task-tags" value={draft} maxLength={60} onChange={e => setDraft(e.target.value)} onBlur={add} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} /><Button type="button" variant="outline" disabled={!draft.trim() || full} onClick={add}>Add</Button></div>
    {offered.length > 0 && !full && <div role="group" aria-label="Suggested tags" className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-muted-foreground">Suggested:</span>
      {offered.map(tag => <button key={tag} type="button" onClick={() => addTag(tag)} aria-label={`Add tag ${tag}`} className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-2.5 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Plus className="h-3 w-3" aria-hidden="true" />{tag}</button>)}
    </div>}
    <div className="flex flex-wrap gap-2">{value.map(tag => <Badge variant="outline" key={tag} className="gap-1">{tag}<Button type="button" size="icon" variant="ghost" className="h-5 w-5" aria-label={`Remove ${tag}`} onClick={() => onChange(value.filter(t => t !== tag))}><X className="h-3 w-3" /></Button></Badge>)}</div>
  </div>;
}
