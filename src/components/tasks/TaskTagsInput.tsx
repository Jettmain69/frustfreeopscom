import { useState } from 'react';
import { X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { useAiSuggestions } from '@/hooks/use-ai-suggestions';
import { AiSuggestionChips } from '@/components/app/AiSuggestionChips';

const MAX_TAGS = 20;

/** AI offers one-click tags from what is typed and `context` (the task so far); `suggestions` is the fallback list. */
export function TaskTagsInput({ value, onChange, suggestions = [], context = '' }: { value: string[]; onChange: (tags: string[]) => void; suggestions?: string[]; context?: string }) {
  const [draft, setDraft] = useState('');
  const full = value.length >= MAX_TAGS;
  const addTag = (raw: string) => {
    const tag = raw.trim();
    if (!tag || full) return;
    if (!value.some(t => t.toLowerCase() === tag.toLowerCase())) onChange([...value, tag]);
  };
  const add = () => { addTag(draft); setDraft(''); };
  const ai = useAiSuggestions('task_tag', draft, { context, exclude: value });
  const offered = ai.failed ? suggestions.filter(s => !value.some(t => t.toLowerCase() === s.toLowerCase())) : ai.suggestions;
  return <div className="space-y-2">
    <Label htmlFor="task-tags">Skill tags (optional)</Label>
    <div className="flex gap-2"><Input id="task-tags" value={draft} maxLength={60} onChange={e => setDraft(e.target.value)} onBlur={add} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} /><Button type="button" variant="outline" disabled={!draft.trim() || full} onClick={add}>Add</Button></div>
    {!full && <AiSuggestionChips add label="Suggested tags" suggestions={offered} loading={ai.loading} onPick={tag => { addTag(tag); setDraft(''); }} />}
    <div className="flex flex-wrap gap-2">{value.map(tag => <Badge variant="outline" key={tag} className="gap-1">{tag}<Button type="button" size="icon" variant="ghost" className="h-5 w-5" aria-label={`Remove ${tag}`} onClick={() => onChange(value.filter(t => t !== tag))}><X className="h-3 w-3" /></Button></Badge>)}</div>
  </div>;
}
