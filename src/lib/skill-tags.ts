import { addSkill } from "./signup";

export const MAX_SKILL_TAGS = 12;
export const MAX_SKILL_TAG_LENGTH = 40;
export const SUGGESTED_SKILL_TAGS = ["Full-Stack Dev", "SEO Specialist", "Video Editor", "Copywriting", "UI/UX Design", "Graphic Design", "Data Entry", "Virtual Assistant", "Social Media", "Bookkeeping"] as const;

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
