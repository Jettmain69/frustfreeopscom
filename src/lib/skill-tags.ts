import { addSkill } from "./signup";

export const MAX_SKILL_TAGS = 12;
export const MAX_SKILL_TAG_LENGTH = 40;
export const SUGGESTED_SKILL_TAGS = ["Full-Stack Dev", "SEO Specialist", "Video Editor", "Copywriting", "UI/UX Design", "Graphic Design", "Data Entry", "Virtual Assistant", "Social Media", "Bookkeeping", "Web Development", "Content Writing", "Translation", "Customer Support", "Research", "Excel / Spreadsheets"] as const;

/** Adds one skill tag; mirrors the limits enforced by save_professional_profile. */
export function addSkillTag(tags: string[], value: string): { tags: string[]; error: string } {
  const tag = value.trim();
  if (!tag) return { tags, error: "" };
  if (tag.length > MAX_SKILL_TAG_LENGTH) return { tags, error: `Each skill tag must be ${MAX_SKILL_TAG_LENGTH} characters or fewer.` };
  const next = addSkill(tags, tag);
  if (next === tags) return { tags, error: "" };
  if (next.length > MAX_SKILL_TAGS) return { tags, error: `Add up to ${MAX_SKILL_TAGS} skill tags.` };
  return { tags: next, error: "" };
}

/** Suggestions a worker can tap instead of typing: not yet chosen, and matching what is typed so far. */
export const skillSuggestions = (chosen: string[], draft: string, limit = 8): string[] => {
  const typed = draft.trim().toLowerCase();
  const taken = new Set(chosen.map(skill => skill.toLowerCase()));
  return SUGGESTED_SKILL_TAGS.filter(tag => !taken.has(tag.toLowerCase()) && (!typed || tag.toLowerCase().includes(typed))).slice(0, limit);
};
