import { z } from "zod";

export const SUPPORT_CATEGORIES = [
  { value: "account", label: "Account & sign-in" },
  { value: "payments", label: "Payments & withdrawals" },
  { value: "task", label: "A task or project" },
  { value: "technical", label: "Something is not working" },
  { value: "other", label: "Other" },
] as const;
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number]["value"];
export const supportCategoryLabel = (value: string) => SUPPORT_CATEGORIES.find(c => c.value === value)?.label ?? "Other";

export const SUPPORT_STATUSES = [
  { value: "open", label: "Open" },
  { value: "in_progress", label: "In Progress" },
  { value: "resolved", label: "Resolved" },
] as const;
export type SupportStatus = (typeof SUPPORT_STATUSES)[number]["value"];
export const supportStatusLabel = (value: string) => SUPPORT_STATUSES.find(s => s.value === value)?.label ?? value;

export const supportTicketSchema = z.object({
  subject: z.string().trim().min(3, "Write a short subject (at least 3 characters).").max(140, "Keep the subject under 140 characters."),
  category: z.enum(["account", "payments", "task", "technical", "other"], { errorMap: () => ({ message: "Choose a category." }) }),
  description: z.string().trim().min(10, "Describe the issue in at least 10 characters.").max(5000, "Keep the description under 5,000 characters."),
});

export const SUPPORT_BUCKET = "support-attachments";
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export const ATTACHMENT_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf"];

/** Returns why a file cannot be attached, or null when it is fine. Mirrors the private bucket's limits. */
export const attachmentError = (file: { size: number; type: string }) => {
  if (!ATTACHMENT_TYPES.includes(file.type)) return "Attach a PNG, JPG, WEBP or GIF image, or a PDF.";
  if (file.size > MAX_ATTACHMENT_BYTES) return "The file is larger than 5 MB.";
  return null;
};

/** Files live under the owner's own folder so storage rules can check ownership. */
export const attachmentPath = (userId: string, fileName: string, id: string = crypto.randomUUID()) => {
  const ext = (fileName.split(".").pop() ?? "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5);
  return `${userId}/${id}${ext ? `.${ext}` : ""}`;
};
