import { useState } from 'react';
import { X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';

export function TaskTagsInput({ value, onChange }: { value: string[]; onChange: (tags: string[]) => void }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const tag = draft.trim();
    if (!tag || value.length >= 20) return;
    if (!value.some(t => t.toLowerCase() === tag.toLowerCase())) onChange([...value, tag]);
    setDraft('');
  };
  return <div className="space-y-2">
    <Label htmlFor="task-tags">Skill tags (optional)</Label>
    <div className="flex gap-2"><Input id="task-tags" value={draft} maxLength={60} onChange={e => setDraft(e.target.value)} onBlur={add} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} /><Button type="button" variant="outline" disabled={!draft.trim() || value.length >= 20} onClick={add}>Add</Button></div>
    <div className="flex flex-wrap gap-2">{value.map(tag => <Badge variant="outline" key={tag} className="gap-1">{tag}<Button type="button" size="icon" variant="ghost" className="h-5 w-5" aria-label={`Remove ${tag}`} onClick={() => onChange(value.filter(t => t !== tag))}><X className="h-3 w-3" /></Button></Badge>)}</div>
  </div>;
}