import type { TaskCategory } from "./tasks";

/** Starter tags per category, offered under the tag box while posting. */
const BY_CATEGORY: Record<TaskCategory, string[]> = {
  "Data Entry": ["Excel", "Google Sheets", "Data Cleaning", "Copy Typing", "Web Research", "CRM"],
  "Social Media": ["Instagram", "TikTok", "LinkedIn", "Content Calendar", "Captions", "Community Management"],
  "Video Editing": ["Reels", "YouTube", "Subtitles", "Colour Grading", "Motion Graphics", "Short-form"],
  "Research": ["Market Research", "Lead Generation", "Competitor Analysis", "Web Research", "Report Writing"],
  "Design": ["Logo Design", "Canva", "Figma", "Branding", "Social Media Graphics", "Presentation"],
  "Customer Support": ["Email Support", "Live Chat", "Helpdesk", "Order Tracking", "Zendesk"],
  "Content": ["Blog Writing", "Copywriting", "SEO", "Proofreading", "Newsletter", "Product Descriptions"],
  "Web Development / Software": ["WordPress", "Shopify", "React", "JavaScript", "Python", "Bug Fixing", "Landing Page", "API Integration", "Automation"],
  "Other": ["Virtual Assistance", "Translation", "Transcription", "Admin Support"],
};

/** Words in the title or description that point to a tag. */
const KEYWORDS: [RegExp, string][] = [
  [/\blogos?\b/i, "Logo Design"], [/\bcanva\b/i, "Canva"], [/\bfigma\b/i, "Figma"], [/\bbrand(ing)?\b/i, "Branding"],
  [/\bexcel\b|\bspreadsheets?\b/i, "Excel"], [/\bgoogle sheets?\b/i, "Google Sheets"], [/\bleads?\b/i, "Lead Generation"],
  [/\binstagram\b/i, "Instagram"], [/\btiktok\b/i, "TikTok"], [/\blinkedin\b/i, "LinkedIn"], [/\byoutube\b/i, "YouTube"], [/\breels?\b/i, "Reels"],
  [/\bsubtitles?\b|\bcaptions?\b/i, "Subtitles"], [/\bblogs?\b|\barticles?\b/i, "Blog Writing"], [/\bseo\b/i, "SEO"], [/\bproofread/i, "Proofreading"],
  [/\bcopywrit/i, "Copywriting"], [/\bnewsletters?\b/i, "Newsletter"], [/\btranslat/i, "Translation"], [/\btranscri/i, "Transcription"],
  [/\bwordpress\b/i, "WordPress"], [/\bshopify\b/i, "Shopify"], [/\breact\b/i, "React"], [/\bpython\b/i, "Python"], [/\bjavascript\b|\btypescript\b/i, "JavaScript"],
  [/\bwebsites?\b|\blanding pages?\b/i, "Landing Page"], [/\bbugs?\b|\bfix(es|ing)?\b/i, "Bug Fixing"], [/\bapis?\b/i, "API Integration"], [/\bautomat/i, "Automation"],
  [/\bpresentation\b|\bpitch deck\b|\bslides\b/i, "Presentation"], [/\bemails?\b/i, "Email Support"], [/\bresearch\b/i, "Web Research"],
];

/** Tags to offer: those named by the task's own words first, then the category's starters; tags already chosen are left out. */
export function suggestTags(task: { category?: string | null; title?: string | null; description?: string | null }, chosen: string[] = [], limit = 8): string[] {
  const words = `${task.title ?? ""} ${task.description ?? ""}`;
  const taken = new Set(chosen.map(tag => tag.trim().toLowerCase()));
  const out: string[] = [];
  const offer = (tag: string) => { const key = tag.toLowerCase(); if (!taken.has(key)) { taken.add(key); out.push(tag); } };
  for (const [pattern, tag] of KEYWORDS) if (pattern.test(words)) offer(tag);
  for (const tag of BY_CATEGORY[task.category as TaskCategory] ?? []) offer(tag);
  return out.slice(0, limit);
}
