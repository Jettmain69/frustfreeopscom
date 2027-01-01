/** Client profile completion: the one place that decides which fields count and how much. Identity verification is never part of it, and it never gates posting. */
export const CLIENT_INDUSTRIES = [
  "E-commerce & Retail", "Marketing & Advertising", "Software & Technology", "Media & Content Creation", "Education & Coaching",
  "Finance & Accounting", "Real Estate", "Healthcare & Wellness", "Consulting & Professional Services", "Travel & Hospitality",
  "Non-profit", "Individual / Personal projects", "Other",
] as const;

export type ClientProfileFields = { business_name?: string | null; industry?: string | null; business_description?: string | null; typical_needs?: string | null };
export const CLIENT_PROFILE_LIMITS = { nameMax: 120, industryMax: 80, descriptionMin: 40, descriptionWords: 6, descriptionMax: 1500, needsMin: 30, needsWords: 5, needsMax: 1000 } as const;

const text = (value?: string | null) => (value ?? "").trim();
/** Different real words (with a letter), so repeated or keyboard-mash filler does not count as a description. */
const distinctWords = (value: string) => new Set(value.toLowerCase().split(/\s+/).filter(word => /\p{L}{2,}/u.test(word))).size;
const written = (value: string | null | undefined, minChars: number, minWords: number) => text(value).length >= minChars && distinctWords(text(value)) >= minWords;

const L = CLIENT_PROFILE_LIMITS;
/** Weights add up to 100. */
export const CLIENT_PROFILE_FIELDS = [
  { key: "business_name", label: "Business or individual name", weight: 20, hint: "Add the name you work under (at least 2 letters).", done: (p: ClientProfileFields) => (text(p.business_name).match(/\p{L}/gu) ?? []).length >= 2 },
  { key: "industry", label: "Industry", weight: 20, hint: "Choose the industry you work in.", done: (p: ClientProfileFields) => text(p.industry).length > 0 },
  { key: "business_description", label: "Business description", weight: 30, hint: `Describe what you do in at least ${L.descriptionMin} characters and ${L.descriptionWords} different words.`, done: (p: ClientProfileFields) => written(p.business_description, L.descriptionMin, L.descriptionWords) },
  { key: "typical_needs", label: "Typical outsourcing requirements", weight: 30, hint: `Describe the work you usually outsource in at least ${L.needsMin} characters and ${L.needsWords} different words.`, done: (p: ClientProfileFields) => written(p.typical_needs, L.needsMin, L.needsWords) },
] as const;

export const CLIENT_PROFILE_COMPLETE_MESSAGE = "Your profile is complete! You're ready to connect with skilled professionals.";

export function clientProfileCompletion(profile: ClientProfileFields | null | undefined) {
  const fields = CLIENT_PROFILE_FIELDS.map(field => ({ key: field.key, label: field.label, weight: field.weight, hint: field.hint, done: field.done(profile ?? {}) }));
  return { percent: fields.reduce((sum, field) => sum + (field.done ? field.weight : 0), 0), fields };
}

/** Length checks mirrored by save_client_profile_details; empty fields are allowed so the profile can be filled in steps. */
export function clientProfileError(p: ClientProfileFields): string {
  const name = text(p.business_name);
  if (name && (name.length < 2 || name.length > L.nameMax)) return `Your name must be 2 to ${L.nameMax} characters.`;
  if (text(p.business_description).length > L.descriptionMax) return `Keep the business description under ${L.descriptionMax} characters.`;
  if (text(p.typical_needs).length > L.needsMax) return `Keep the outsourcing requirements under ${L.needsMax} characters.`;
  return "";
}
