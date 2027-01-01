import { z } from "zod";
import registrationStates from "./registration-states.json";

export const statesForCountry = (country: string): string[] =>
  (registrationStates as Record<string, string[]>)[country] ?? [];

export const SIGNUP_CATEGORIES = ["Data Entry", "Customer Support", "Research", "Content Writing", "Design", "Virtual Assistance", "Social Media", "Translation", "Other"] as const;

export const signupConsentSchema = z.literal(true, { errorMap: () => ({ message: "Agree to the Terms of Service and Privacy Policy to create your account." }) });

export const signupBasicsSchema = z.object({
  name: z.string().trim().min(1, "Enter your name."),
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter a password."),
  role: z.enum(["client", "worker"], { errorMap: () => ({ message: "Choose Client or Professional." }) }),
  country: z.string().refine((code) => REGION_CODES.includes(code), "Select your country."),
  state: z.string().trim().min(1, "Select your state."),
}).superRefine((details, context) => {
  if (details.state && !statesForCountry(details.country).includes(details.state)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["state"], message: "Select a valid state for your country." });
  }
});

export const addSkill = (skills: string[], value: string) => {
  const skill = value.trim();
  return skill && !skills.some((item) => item.toLowerCase() === skill.toLowerCase()) ? [...skills, skill] : skills;
};

export const signupPreferences = (role: "client" | "worker", categories: string[], skills: string[], otherTasks: string, skip = false) => ({
  work_categories: skip ? [] : categories,
  skills: skip || role === "client" ? [] : skills,
  other_tasks: skip || role === "client" ? null : otherTasks.trim() || null,
});
const REGION_CODES = "AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PR PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VN VU WS XK YE ZA ZM ZW".split(" ");
const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
export const COUNTRIES = REGION_CODES.map((code) => ({ code, name: regionNames.of(code) ?? code })).sort((a, b) => a.name.localeCompare(b.name));
export const signupCountry = (code: string) => (REGION_CODES.includes(code) ? code : null);

export const DUPLICATE_EMAIL_MESSAGE = "An account with this email already exists. Sign in instead, or use a different email.";
/** One email, one account: the sign-up service answers a repeated email with an error or with a user that has no new identity. */
export const isDuplicateSignup = (errorMessage: string | null, identities: unknown[] | null | undefined) =>
  errorMessage !== null ? /already (registered|exists|been registered)/i.test(errorMessage) : Array.isArray(identities) && identities.length === 0;
