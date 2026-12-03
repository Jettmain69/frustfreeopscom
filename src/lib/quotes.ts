import { z } from "zod";
import { PRICE_BANDS, TASK_CATEGORIES } from "./tasks";
import { isSecureLink } from "./links";

/** Limits mirror create_quote_request() and send_quote_message() in the database. */
export const QUOTE_LIMITS = { titleMin: 5, titleMax: 140, briefMin: 100, briefMax: 8000, sectionMin: 20, sectionMax: 3000, messageMax: 5000, amountMax: 1_000_000 } as const;

const day = z.string().refine(v => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Choose a date.");
export const todayIso = (now: Date = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

/** The quotation brief: more detailed than a task post, and it carries no price. */
export const quoteRequestSchema = z.object({
  title: z.string().trim().min(QUOTE_LIMITS.titleMin, "Enter a project title of at least 5 characters.").max(QUOTE_LIMITS.titleMax, "Keep the title under 140 characters."),
  category: z.enum(TASK_CATEGORIES, { errorMap: () => ({ message: "Choose a category." }) }),
  brief: z.string().trim().min(QUOTE_LIMITS.briefMin, "Describe the project in at least 100 characters.").max(QUOTE_LIMITS.briefMax, "Keep the project overview under 8,000 characters."),
  goals: z.string().trim().min(QUOTE_LIMITS.sectionMin, "Describe your goals in at least 20 characters.").max(QUOTE_LIMITS.sectionMax, "Keep the goals under 3,000 characters."),
  deliverables: z.string().trim().min(QUOTE_LIMITS.sectionMin, "List the deliverables in at least 20 characters.").max(QUOTE_LIMITS.sectionMax, "Keep the deliverables under 3,000 characters."),
  requirements: z.string().trim().max(QUOTE_LIMITS.sectionMax, "Keep the requirements under 3,000 characters."),
  budget_band: z.string().refine(v => v === "" || PRICE_BANDS.some(band => band.key === v), "Choose a budget range."),
  start_date: day,
  target_date: day,
  reference_url: z.string().trim().refine(v => v === "" || isSecureLink(v), "The reference link must start with https://"),
  tags: z.array(z.string().trim().min(1).max(60)).max(20, "Add no more than 20 tags."),
}).superRefine((value, ctx) => {
  if (value.target_date && value.target_date < todayIso()) ctx.addIssue({ code: "custom", path: ["target_date"], message: "The target date cannot be in the past." });
  if (value.start_date && value.target_date && value.start_date > value.target_date) ctx.addIssue({ code: "custom", path: ["start_date"], message: "The start date must be before the target date." });
});
export type QuoteRequestForm = z.input<typeof quoteRequestSchema>;
export const emptyQuoteForm: QuoteRequestForm = { title: "", category: "" as QuoteRequestForm["category"], brief: "", goals: "", deliverables: "", requirements: "", budget_band: "", start_date: "", target_date: "", reference_url: "", tags: [] };

/** Quotations are a Pro-only area for every role; mirrors quote_access() in the database. */
export const canUseQuotations = (plan: string | null | undefined): boolean => plan === "pro";

/** Pro clients' requests are tagged Featured (the database decides; this only previews it in the form). */
export const quoteIsFeaturedFor = (plan: string | null | undefined): boolean => plan === "pro";

/** A worker's optional quote: empty is fine, otherwise a positive USD amount with up to two decimals. */
export const parseQuoteAmount = (value: string): { ok: true; amount: number | null } | { ok: false } => {
  const text = value.trim();
  if (!text) return { ok: true, amount: null };
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return { ok: false };
  const amount = Number(text);
  return amount > 0 && amount <= QUOTE_LIMITS.amountMax ? { ok: true, amount } : { ok: false };
};

export type QuoteThread = { worker_id: string; worker_name: string; worker_avatar_url: string | null; last_message_at: string; message_count: number; latest_amount: number | null };
export type QuoteRequest = {
  id: string; title: string; category: string; brief: string; goals: string; deliverables: string; requirements: string | null;
  budget_band: string | null; start_date: string | null; target_date: string | null; reference_url: string | null; tags: string[];
  featured: boolean; status: "open" | "closed"; created_at: string; client_name: string; client_avatar_url: string | null; mine: boolean; threads: QuoteThread[];
};

/** Home highlights only open, Featured requests from other clients. */
export const featuredForHome = (requests: QuoteRequest[]): QuoteRequest[] => requests.filter(r => r.featured && r.status === "open");
