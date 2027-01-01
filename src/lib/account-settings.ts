import { z } from "zod";
import { getCountries, getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/min";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

/** The six Settings categories, in menu order. */
export const SETTINGS_SECTIONS = [
  { id: "personal", label: "Personal Information", description: "Name, email, mobile number, addresses and profile" },
  { id: "security", label: "Login & Security", description: "Password, 2-step sign-in, devices and sign-in history" },
  { id: "privacy", label: "Privacy & Visibility", description: "Who can see your profile and activity, blocked accounts" },
  { id: "notifications", label: "Notifications", description: "Email, in-app and push alerts by topic" },
  { id: "billing", label: "Payment & Billing", description: "Payment methods, subscription, billing details and payouts" },
  { id: "account", label: "Account Management", description: "Switch role, membership, deactivate, delete, download your data" },
] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number]["id"];

/** Older links point at a heading (/settings#plan); each heading now lives inside one category. */
const HASH_SECTIONS: Record<string, SettingsSection> = { "client-profile": "personal", notifications: "notifications", plan: "billing", "founding-membership": "account", "login-sessions": "security" };
export function settingsSectionFor(param: string | null, hash: string): SettingsSection | null {
  if (SETTINGS_SECTIONS.some(s => s.id === param)) return param as SettingsSection;
  return HASH_SECTIONS[hash.replace(/^#/, "")] ?? null;
}

export type Address = { id: string; kind: "residential" | "business"; label: string | null; recipient: string | null; line1: string; line2: string | null; city: string; region: string | null; postal_code: string | null; country: string; is_primary: boolean; created_at: string; updated_at: string };
export type Obligation = { code: string; message: string; action: string; link: string; blocks_deactivation: boolean };
export type NotificationChannel = "email" | "in_app" | "push";
export type AccountSettingsData = {
  personal: { first_name: string | null; last_name: string | null; name: string | null; email: string | null; pending_email: string | null; phone: string | null; phone_verified_at: string | null; pending_phone: string | null; country: string | null; state: string | null };
  security: { has_password: boolean; providers: string[]; login_activity: { id: string; signed_in_at: string; user_agent: string | null; country: string | null; is_current: boolean }[] };
  addresses: Address[];
  privacy: { profile_visibility: "public" | "restricted"; show_online_status: boolean; show_work_history: boolean; usage_analytics: boolean; blocked: { user_id: string; name: string; avatar_url: string | null; blocked_at: string }[] };
  notifications: { channels: Record<NotificationChannel, boolean>; categories: Record<string, boolean> };
  billing: { billing_name: string; company_name: string; tax_id_type: string; tax_id: string; billing_address_id: string | null; payment_method_on_file: boolean; plan: string };
  account: { deactivated_at: string | null; active_role: string | null; roles: string[]; deletion_request: { id: string; status: string; reason: string | null; requested_at: string; reviewed_at: string | null; review_note: string | null } | null; obligations: Obligation[] };
};

/** Every Settings read and write goes through the one server function, which checks the signed-in account itself. */
export async function callSettings<T = AccountSettingsData>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc("account_settings", { action, payload: payload as Json });
  if (error) throw new Error(error.message || "Settings could not be reached. Please try again.");
  return data as unknown as T;
}

export const CHANNELS: { key: NotificationChannel; label: string; help: string }[] = [
  { key: "email", label: "Email notifications", help: "A short email saying something is waiting, with a link into FrustFreeOps." },
  { key: "in_app", label: "In-app notifications", help: "The Notifications list and its number in the menu." },
  { key: "push", label: "Browser push notifications", help: "Alerts on devices where you switched push on, even when FrustFreeOps is closed." },
];

type Item = { key: string; label: string; help: string; roles?: ("client" | "worker")[] };
/** The switchable topics. Keys match notification_category_keys() in the database. */
export const NOTIFICATION_GROUPS: { id: string; title: string; items: Item[] }[] = [
  { id: "projects", title: "Project notifications", items: [
    { key: "project_new", label: "Project creation", help: "When a project you posted goes live.", roles: ["client"] },
    { key: "project_applications", label: "Applications and interest", help: "Professionals interested in your project, and answers to your own interest or re-open requests." },
    { key: "project_quotations", label: "Quotations", help: "New quotes and decisions on quotes." },
    { key: "project_hiring", label: "Hiring and assignment", help: "Selections, project agreements, call bookings and budget proposals." },
    { key: "project_progress", label: "Project progress", help: "Deadline and phase reminders, revisions, recordings and plan updates." },
    { key: "project_milestones", label: "Milestone submissions", help: "Work and milestone uploads and their reviews." },
    { key: "project_completion", label: "Project completion", help: "Approvals, including automatic approval." },
    { key: "project_cancellation", label: "Project cancellation", help: "When a project you are part of is cancelled." },
    { key: "recurring_updates", label: "Recurring task updates", help: "When a recurring posting is ready for your review. Shown in the app only.", roles: ["client"] },
  ] },
  { id: "payments", title: "Payment notifications", items: [
    { key: "payment_received", label: "Payment received", help: "When your payment for a project is confirmed.", roles: ["client"] },
    { key: "payment_released", label: "Payment released", help: "When earnings are added to your wallet.", roles: ["worker"] },
    { key: "refunds", label: "Refunds", help: "When a refund is confirmed by the payment provider.", roles: ["client"] },
    { key: "withdrawals_requested", label: "Withdrawal requests", help: "A confirmation each time you request a withdrawal.", roles: ["worker"] },
    { key: "withdrawals_completed", label: "Withdrawal completion", help: "When a withdrawal is marked as completed.", roles: ["worker"] },
  ] },
  { id: "messages", title: "Message notifications", items: [
    { key: "messages_new", label: "New messages", help: "New chat messages on your projects." },
    { key: "messages_replies", label: "Conversation replies", help: "Replies in your quotation conversations." },
    { key: "support_replies", label: "Support replies", help: "An email when the team replies to your support ticket. The reply is always in Support." },
  ] },
];
/** Always sent, whatever the switches say. */
export const MANDATORY_NOTICES = [
  "Sign-in, password, email-change and verification-code emails",
  "Disputes opened on your projects",
  "Payments that could not be taken, and failed refunds or withdrawals",
  "Messages and warnings from the FrustFreeOps team",
  "The notice that work has started on your project",
];
export const visibleNotificationGroups = (roles: string[]) => NOTIFICATION_GROUPS.map(g => ({ ...g, items: g.items.filter(i => !i.roles || i.roles.some(r => roles.includes(r))) })).filter(g => g.items.length > 0);

export function nameError(first: string, last: string): string {
  const ok = (v: string) => v.trim().length >= 1 && v.trim().length <= 60 && /\p{L}/u.test(v);
  if (!ok(first)) return "Enter your first name (up to 60 characters).";
  if (!ok(last)) return "Enter your last name (up to 60 characters).";
  return "";
}

/** At least 8 characters with a lower-case letter, an upper-case letter and a number. */
export function passwordError(password: string): string {
  if (password.length < 8) return "Use at least 8 characters.";
  if (password.length > 72) return "Use at most 72 characters.";
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) return "Include a lower-case letter, an upper-case letter and a number.";
  return "";
}
export const emailSchema = z.string().trim().toLowerCase().email().max(255);

const regionNames = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
export const countryLabel = (code: string | null | undefined) => (code && /^[A-Z]{2}$/.test(code) ? regionNames?.of(code) ?? code : null);
/** Country calling codes for the mobile-number picker, by country name. */
export const DIAL_CODES = getCountries().map(code => ({ country: code as string, name: regionNames?.of(code) ?? code, dial: `+${getCountryCallingCode(code)}` })).sort((a, b) => a.name.localeCompare(b.name));
/** The full international number, or an error message when it is not a possible number for that country. */
export function mobileNumber(country: string, national: string): { e164: string; error: string } {
  const parsed = parsePhoneNumberFromString(national.trim(), country as CountryCode);
  if (!parsed || !parsed.isValid()) return { e164: "", error: "Enter a valid mobile number for the selected country." };
  return { e164: parsed.number, error: "" };
}

export const TAX_ID_TYPES = [{ value: "vat", label: "VAT number" }, { value: "gst", label: "GST number" }, { value: "ein", label: "EIN / Tax ID" }, { value: "other", label: "Other tax registration" }];
export function billingError(b: { billing_name: string; company_name: string; tax_id_type: string; tax_id: string }): string {
  if (b.billing_name.length > 120 || b.company_name.length > 120) return "Keep names under 120 characters.";
  if (Boolean(b.tax_id.trim()) !== Boolean(b.tax_id_type)) return "Enter both the tax registration type and number, or leave both empty.";
  if (b.tax_id.trim() && !/^[A-Za-z0-9 ./-]{4,40}$/.test(b.tax_id.trim())) return "Enter a tax registration number of 4 to 40 letters and digits.";
  return "";
}
export function addressError(a: { kind: string; line1: string; city: string; country: string }): string {
  if (a.kind !== "residential" && a.kind !== "business") return "Choose residential or business.";
  if (!a.line1.trim()) return "Enter the address line.";
  if (!a.city.trim()) return "Enter the city.";
  if (!/^[A-Z]{2}$/.test(a.country)) return "Choose a country.";
  return "";
}
export const formatAddress = (a: Address) => [a.line1, a.line2, [a.city, a.region, a.postal_code].filter(Boolean).join(", "), countryLabel(a.country)].filter(Boolean).join(" · ");

/** Saves a personal data export as a file on this device only; nothing is stored on the server. */
export function downloadJson(filename: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
