import { useState, type ReactNode } from "react";
import { Briefcase, ChevronDown, ChevronUp, FileText, User, X } from "lucide-react";
import { TASK_CATEGORIES, PRICE_BANDS } from "@/lib/tasks";
import { EMPTY_FILTERS, MARKER_COLORS, STATE_META, countryName, filtersActive, type ConnectionLineFilters, type ConnectionState, type GlobeFilters } from "@/lib/connecting/geo";
import type { GlobeQuality } from "./GlobeScene";
import { cn } from "@/lib/utils";

export type GlobeSettings = { quality: GlobeQuality; effects: boolean; rotate: boolean; reducedMotion: boolean };
const SETTINGS_KEY = "ffo-connecting-settings";
export const loadSettings = (): GlobeSettings => {
  const base: GlobeSettings = { quality: window.innerWidth < 768 ? "standard" : "high", effects: true, rotate: true, reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false };
  try { return { ...base, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") }; } catch { return base; }
};
export const saveSettings = (s: GlobeSettings) => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* private mode */ } };

/** A floating glass panel with its own close button; never a portal, so it also shows in fullscreen. */
export function Floating({ title, onClose, className, children }: { title: string; onClose: () => void; className?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className={cn("connect-glass absolute z-30 w-[min(20rem,calc(100vw-2rem))] p-4 animate-in fade-in-0 zoom-in-95", className)}>
      <div className="mb-3 flex items-center justify-between"><h2 className="font-sans text-sm font-semibold not-italic">{title}</h2><button type="button" onClick={onClose} aria-label={`Close ${title}`} className="rounded-md p-1 text-muted-foreground hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><X className="h-4 w-4" /></button></div>
      {children}
    </section>
  );
}

const Check = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) => (
  <label className="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" checked={checked} onChange={e => onChange(e.target.checked)} />{label}</label>
);

export function FiltersPanel({ filters, countries, hasCountry, onChange, onClose }: { filters: GlobeFilters; countries: string[]; hasCountry: boolean; onChange: (f: GlobeFilters) => void; onClose: () => void }) {
  const set = <K extends keyof GlobeFilters>(key: K, value: GlobeFilters[K]) => onChange({ ...filters, [key]: value });
  return (
    <Floating title="Search and filters" onClose={onClose} className="right-4 top-16">
      <div className="space-y-3">
        <input type="search" autoFocus className="connect-field" placeholder="Search by task title" aria-label="Search by task title" value={filters.q} onChange={e => set("q", e.target.value)} />
        <div className="grid grid-cols-2 gap-2">
          <select className="connect-field" aria-label="Category" value={filters.category} onChange={e => set("category", e.target.value)}><option value="">All categories</option>{TASK_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}</select>
          <select className="connect-field" aria-label="Country" value={filters.country} onChange={e => set("country", e.target.value)}><option value="">All countries</option>{countries.map(c => <option key={c} value={c}>{countryName(c)}</option>)}</select>
          <select className="connect-field" aria-label="Project type" value={filters.type} onChange={e => set("type", e.target.value as GlobeFilters["type"])}><option value="">Fixed and hourly</option><option value="fixed">Fixed-price</option><option value="hourly">Hourly</option></select>
          <select className="connect-field" aria-label="Budget range" value={filters.band} onChange={e => set("band", e.target.value)}><option value="">Any budget</option>{PRICE_BANDS.map(b => <option key={b.key} value={b.key}>{b.range}</option>)}</select>
        </div>
        <select className="connect-field" aria-label="Where" value={filters.scope} disabled={!hasCountry} onChange={e => set("scope", e.target.value as GlobeFilters["scope"])}><option value="">Domestic and international</option><option value="domestic">Domestic opportunities</option><option value="international">International opportunities</option></select>
        {!hasCountry && <p className="text-xs text-muted-foreground">Add your country in your profile to use the domestic and international filter.</p>}
        <Check label="Recently posted (last 48 hours)" checked={filters.recent} onChange={v => set("recent", v)} />
        <Check label="My interested tasks" checked={filters.mine} onChange={v => set("mine", v)} />
        {filtersActive(filters) && <button type="button" onClick={() => onChange(EMPTY_FILTERS)} className="text-sm font-medium text-primary underline-offset-4 hover:underline">Clear all filters</button>}
      </div>
    </Floating>
  );
}

export function SettingsPanel({ settings, effectsAllowed, onChange, onClose }: { settings: GlobeSettings; effectsAllowed: boolean; onChange: (s: GlobeSettings) => void; onClose: () => void }) {
  return (
    <Floating title="Globe settings" onClose={onClose} className="right-4 top-16">
      <fieldset className="space-y-2"><legend className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Graphics</legend>
        {([["high", "High quality"], ["standard", "Standard quality"], ["reduced", "Reduced graphics"]] as const).map(([value, label]) => (
          <label key={value} className="flex cursor-pointer items-center gap-2 text-sm"><input type="radio" name="globe-quality" className="h-4 w-4 accent-[hsl(var(--primary))]" checked={settings.quality === value} onChange={() => onChange({ ...settings, quality: value })} />{label}</label>
        ))}
      </fieldset>
      <div className="mt-4 space-y-2 border-t border-white/10 pt-3">
        <Check label="Rotate the globe when idle" checked={settings.rotate} onChange={v => onChange({ ...settings, rotate: v })} />
        <Check label="Cosmic effects" checked={settings.effects && effectsAllowed} onChange={v => onChange({ ...settings, effects: v })} />
        {!effectsAllowed && <p className="text-xs text-muted-foreground">Cosmic effects are switched off for everyone at the moment.</p>}
        <Check label="Reduced motion" checked={settings.reducedMotion} onChange={v => onChange({ ...settings, reducedMotion: v })} />
      </div>
    </Floating>
  );
}

export function ConnectionLinesPanel({ filters, onChange, onClose }: { filters: ConnectionLineFilters; onChange: (f: ConnectionLineFilters) => void; onClose: () => void }) {
  const toggleState = (state: ConnectionState, show: boolean) => onChange({ hiddenStates: show ? filters.hiddenStates.filter(s => s !== state) : [...filters.hiddenStates, state] });
  return <Floating title="Connection lines" onClose={onClose} className="right-4 top-16">
    <div className="max-h-[60vh] space-y-4 overflow-y-auto">
      <p className="text-xs text-muted-foreground">Choose the lines shown on the globe. Your connection lists and project records stay unchanged.</p>
      <fieldset className="space-y-2"><legend className="mb-2 text-sm font-semibold">Project status</legend>
        {(Object.keys(STATE_META) as ConnectionState[]).map(s => <Check key={s} label={STATE_META[s].label} checked={!filters.hiddenStates.includes(s)} onChange={show => toggleState(s, show)} />)}
      </fieldset>
      <button type="button" className="text-sm font-medium text-primary" onClick={() => onChange({ hiddenStates: [] })}>Show all connection lines</button>
      <button type="button" className="block text-sm text-muted-foreground" onClick={() => onChange({ hiddenStates: Object.keys(STATE_META) as ConnectionState[] })}>Hide all connection lines</button>
    </div>
  </Floating>;
}

const Swatch = ({ color, line }: { color: string; line?: "solid" | "dashed" | "dotted" }) => line
  ? <span aria-hidden="true" className="inline-block w-6 border-t-2" style={{ borderColor: color, borderTopStyle: line }} />
  : <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color, boxShadow: `0 0 8px ${color}` }} />;
const LINE: Record<ConnectionState, "solid" | "dashed" | "dotted"> = { interest: "dotted", agreement: "dashed", active: "solid", review: "solid", revision: "solid", dispute: "dashed", completed: "solid", resolved: "dashed" };

/** Every colour on the globe is named here with an icon or a line style, so colour is never the only cue. */
export function Legend() {
  const [open, setOpen] = useState(false);
  return (
    <div className="absolute bottom-4 left-4 z-20 max-w-[calc(100vw-6rem)]">
      {open && <ul className="connect-glass mb-2 space-y-1.5 p-3 text-xs">{(Object.keys(STATE_META) as ConnectionState[]).map(s => <li key={s} className="flex items-center gap-2"><Swatch color={STATE_META[s].color} line={LINE[s]} />{STATE_META[s].label}</li>)}</ul>}
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label={open ? "Hide connection legend" : "Show connection legend"} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg px-2 py-1.5 text-xs text-foreground/90 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary sm:text-sm">
        <span className="flex items-center gap-1.5"><Swatch color={MARKER_COLORS.task} /><FileText className="h-3.5 w-3.5" aria-hidden="true" />Open tasks</span>
        <span className="flex items-center gap-1.5"><Swatch color={MARKER_COLORS.worker} /><User className="h-3.5 w-3.5" aria-hidden="true" />Professionals</span>
        <span className="flex items-center gap-1.5"><Swatch color={MARKER_COLORS.client} /><Briefcase className="h-3.5 w-3.5" aria-hidden="true" />Clients</span>
        {open ? <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />}
      </button>
    </div>
  );
}
