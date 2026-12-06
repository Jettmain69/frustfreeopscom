import { Check, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SIGNUP_CATEGORIES, addSkill } from "@/lib/signup";
import { skillSuggestions } from "@/lib/skill-tags";

type Props = {
  role: "client" | "worker";
  categories: string[];
  onCategories: (value: string[]) => void;
  skills: string[];
  onSkills: (value: string[]) => void;
  draft: string;
  onDraft: (value: string) => void;
  onAddSkill: () => void;
  otherTasks: string;
  onOtherTasks: (value: string) => void;
  disabled: boolean;
};

export const SignupPreferences = ({ role, categories, onCategories, skills, onSkills, draft, onDraft, onAddSkill, otherTasks, onOtherTasks, disabled }: Props) => (
  <div className="space-y-6">
    {role === "worker" && <>
      <div className="space-y-3">
        <Label htmlFor="skills">What skills do you have?</Label>
        <div className="flex gap-2">
          <Input id="skills" value={draft} disabled={disabled} placeholder="Add a skill" onChange={(event) => onDraft(event.target.value)} onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); onAddSkill(); }
          }} />
          <Button type="button" variant="outline" size="icon" aria-label="Add skill" title="Add skill" disabled={disabled || !draft.trim()} onClick={onAddSkill}><Plus /></Button>
        </div>
        {skills.length > 0 && <ul className="flex flex-wrap gap-2" aria-label="Your skills">{skills.map((skill) => <li key={skill} className="flex max-w-full items-center gap-1 rounded-md border border-primary/30 bg-primary/10 py-1 pl-3 text-sm">
          <span className="min-w-0 break-words">{skill}</span>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label={`Remove ${skill}`} disabled={disabled} onClick={() => onSkills(skills.filter((item) => item !== skill))}><X className="h-3 w-3" /></Button>
        </li>)}</ul>}
        {skillSuggestions(skills, draft).length > 0 && <div className="space-y-2">
          <p className="text-xs text-muted-foreground">Suggested skills — tap to add</p>
          <div className="flex flex-wrap gap-2">{skillSuggestions(skills, draft).map((skill) => <Button type="button" key={skill} variant="outline" size="sm" className="h-auto min-h-8 rounded-full px-3 py-1" disabled={disabled} onClick={() => { onSkills(addSkill(skills, skill)); onDraft(""); }}><Plus className="h-3.5 w-3.5 shrink-0" />{skill}</Button>)}</div>
        </div>}
      </div>
      <div className="space-y-2"><Label htmlFor="other-tasks">What other tasks are you comfortable doing?</Label><Textarea id="other-tasks" value={otherTasks} disabled={disabled} onChange={(event) => onOtherTasks(event.target.value)} rows={3} /></div>
    </>}
    <fieldset className="space-y-3" disabled={disabled}>
      <legend className="text-sm font-medium">{role === "client" ? "What type of work do you usually need done?" : "Which task categories are you interested in?"}</legend>
      <div className="flex flex-wrap gap-2">{SIGNUP_CATEGORIES.map((category) => {
        const selected = categories.includes(category);
        return <Button type="button" key={category} variant={selected ? "default" : "outline"} size="sm" aria-pressed={selected} className="h-auto min-h-9 max-w-full whitespace-normal rounded-full px-3 py-2 text-left" onClick={() => onCategories(selected ? categories.filter((item) => item !== category) : [...categories, category])}>{selected && <Check className="h-3.5 w-3.5 shrink-0" />}{category}</Button>;
      })}</div>
    </fieldset>
  </div>
);