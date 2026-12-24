import { Link } from 'react-router-dom';
import { LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProTag } from '@/components/ProTag';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { DateTimePicker } from '@/components/ui/date-picker';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { TaskTagsInput } from '@/components/tasks/TaskTagsInput';
import { TASK_CATEGORIES } from '@/lib/tasks';
import type { ConfigurationInput } from '@/lib/client-tools';
export function ProToolLocked({ name }: { name: string }) { return <section className="space-y-4 border-y border-border py-10"><h2 className="flex flex-wrap items-center gap-3 text-2xl font-semibold">{name}<ProTag /></h2><p className="text-muted-foreground">Client Pro is required. Your saved records remain in your account.</p><Button asChild><Link to="/upgrade">Upgrade to Pro</Link></Button></section>; }
export function ToolLoading({ error, loading }: { error?: boolean; loading?: boolean }) { return error ? <p role="alert" className="py-5 text-destructive">This information could not be loaded. Please try again.</p> : loading ? <p role="status" className="flex items-center gap-2 py-5 text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" />Loading…</p> : null; }
export function ConfirmToolAction({ title, description, open, onClose, onConfirm, busy }: { title: string; description: string; open: boolean; onClose: () => void; onConfirm: () => void; busy: boolean }) { return <AlertDialog open={open} onOpenChange={o => { if (!o && !busy) onClose(); }}><AlertDialogContent className="workspace-theme"><AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{description}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy}>Go back</AlertDialogCancel><Button disabled={busy} onClick={onConfirm}>{busy ? 'Saving…' : 'Confirm'}</Button></AlertDialogFooter></AlertDialogContent></AlertDialog>; }
export function ConfigurationFields({ value, onChange, hideDeadline }: { value: ConfigurationInput; onChange: (v: ConfigurationInput) => void; /** Recurring schedules work out each posting's deadline themselves. */ hideDeadline?: boolean }) {
  const change = <K extends keyof ConfigurationInput>(key: K, v: ConfigurationInput[K]) => onChange({ ...value, [key]: v });
  return <div className="space-y-4">
    <div className="space-y-2"><Label htmlFor="tool-task-title">Task title</Label><Input id="tool-task-title" required maxLength={140} value={value.title} onChange={e => change('title', e.target.value)} /></div>
    <div className="space-y-2"><Label htmlFor="tool-task-description">Description</Label><Textarea id="tool-task-description" required maxLength={5000} rows={4} value={value.description} onChange={e => change('description', e.target.value)} /></div>
    <div className="space-y-2"><Label>Category</Label><Select value={value.category} onValueChange={v => change('category', v as ConfigurationInput['category'])}><SelectTrigger aria-label="Task category"><SelectValue placeholder="Choose a category" /></SelectTrigger><SelectContent>{TASK_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>
    <TaskTagsInput value={value.tags} onChange={tags => change('tags', tags)} context={`${value.title}. ${value.description}`} />
    <div className="space-y-2"><Label>Payment basis</Label><div className="flex gap-2" role="radiogroup" aria-label="Payment basis">{(['fixed','hourly'] as const).map(t => <Button key={t} type="button" role="radio" aria-checked={value.pricing_type===t} variant={value.pricing_type===t?'default':'outline'} onClick={() => change('pricing_type', t)}>{t==='fixed'?'Fixed price':'Hourly'}</Button>)}</div></div>
    {value.pricing_type==='fixed' ? <div className="space-y-2"><Label htmlFor="tool-price">Fixed price (USD)</Label><CurrencyInput id="tool-price" min="5" value={value.fixed_price} onChange={e => change('fixed_price', e.target.value)} /></div> : <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="tool-rate">Hourly rate (USD)</Label><CurrencyInput id="tool-rate" min="4" value={value.hourly_rate} onChange={e => change('hourly_rate', e.target.value)} /></div><div className="space-y-2"><Label htmlFor="tool-hours">Maximum hours</Label><Input id="tool-hours" type="number" min="0.25" step="0.25" value={value.max_hours} onChange={e => change('max_hours', e.target.value)} /></div></div>}
    {!hideDeadline && <div className="space-y-2"><Label htmlFor="tool-deadline">{value.pricing_type==='hourly'?'Deliver by':'Deadline (optional)'}</Label><DateTimePicker id="tool-deadline" value={value.deadline} minDate={new Date()} onChange={v => change('deadline', v)} /></div>}
  </div>;
}
