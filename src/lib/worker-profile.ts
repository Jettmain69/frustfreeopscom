/** Worker profile completion: four professional fields, 25% each. Nothing sensitive, paid or verified is ever required for 100%. */
export type WorkerProfileFields = { bio?: string | null; skills?: string[] | null; years_experience?: number | null; portfolio_url?: string | null };

const PLACEHOLDER_HOSTS = ["example.com", "example.org", "example.net", "yourwebsite.com", "your-website.com", "test.com", "localhost"];
/** A real web link: http(s), a dotted host and not a filler address. */
export function isPortfolioLink(value: string | null | undefined): boolean {
  const text = (value ?? "").trim();
  if (!/^https?:\/\//i.test(text)) return false;
  try {
    const host = new URL(text).hostname.toLowerCase().replace(/^www\./, "");
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) && !PLACEHOLDER_HOSTS.includes(host);
  } catch { return false; }
}
const FILLER = /^(n\/?a|none|null|test|todo|tbd|bio|-+|\.+|lorem ipsum.*)$/i;
const realText = (value: string | null | undefined, min: number) => { const t = (value ?? "").trim(); return t.length >= min && !FILLER.test(t) && /\p{L}{2,}/u.test(t); };

export const WORKER_PROFILE_FIELDS = [
  { key: "bio", label: "Professional bio", weight: 25, fieldId: "pp-bio", hint: "Write a short bio of at least 20 characters.", done: (p: WorkerProfileFields) => realText(p.bio, 20) },
  { key: "skills", label: "Skills", weight: 25, fieldId: "pp-tag", hint: "Add at least one skill tag.", done: (p: WorkerProfileFields) => (p.skills ?? []).some(s => realText(s, 2)) },
  // A saved 0 is a real answer (new to the field); only "not answered yet" is incomplete.
  { key: "years_experience", label: "Years of experience", weight: 25, fieldId: "pp-years", hint: "Enter your years of experience (0 is fine).", done: (p: WorkerProfileFields) => p.years_experience != null && Number.isInteger(p.years_experience) && p.years_experience >= 0 && p.years_experience <= 60 },
  { key: "portfolio_url", label: "Portfolio link", weight: 25, fieldId: "pp-url", hint: "Add a link to your portfolio or work samples.", done: (p: WorkerProfileFields) => isPortfolioLink(p.portfolio_url) },
] as const;

export const WORKER_PROFILE_COMPLETE_MESSAGE = "Your professional profile is complete. Clients see everything they need to choose you.";

export function workerProfileCompletion(profile: WorkerProfileFields | null | undefined) {
  const fields = WORKER_PROFILE_FIELDS.map(f => ({ key: f.key, label: f.label, weight: f.weight, fieldId: f.fieldId, hint: f.hint, done: f.done(profile ?? {}) }));
  return { percent: fields.reduce((sum, f) => sum + (f.done ? f.weight : 0), 0), fields, next: fields.find(f => !f.done) ?? null };
}
