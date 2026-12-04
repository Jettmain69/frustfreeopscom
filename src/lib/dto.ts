/** Door to Opportunities (DTO): copy and waitlist rules; join_dto_waitlist enforces the same checks. */
export const DTO_TITLE = "Door to Opportunities";
export const DTO_POINTS = [
  "You work hard, but your work still isn't getting recognised.",
  "You haven't been given a real chance to prove what you can do.",
  "You don't have the money to get started.",
  "What you do have is the skill — and that's what counts.",
];
/** Shown word for word after a worker joins the waitlist. */
export const DTO_WAITLIST_CONFIRMATION = "Currently, due to high volume, we are evaluating the list. Once it is your turn, you will be contacted via email with a meeting link to schedule a discovery call.";

export const DIAL_CODES = ["+91", "+1", "+44", "+61", "+971", "+65", "+60", "+62", "+63", "+92", "+880", "+94", "+977", "+234", "+254", "+27", "+20", "+49", "+33", "+34", "+39", "+31", "+55", "+52", "+81", "+82", "+86", "+7", "+90", "+966"];

export type DtoForm = { email: string; countryCode: string; phone: string; intro: string; canWorkOn: string; experience: string };

export const dtoFormError = (f: DtoForm) => {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim()) || f.email.trim().length > 255) return "Enter a valid email address.";
  if (!/^\+[0-9]{1,4}$/.test(f.countryCode.trim())) return "Choose a country code, such as +91.";
  if (!/^[0-9]{4,15}$/.test(f.phone.replace(/[\s()-]/g, ""))) return "Enter a phone number using digits only.";
  if (f.intro.trim().length < 20) return "Introduce yourself in at least 20 characters.";
  if (f.canWorkOn.trim().length < 10) return "Tell us what you can work on.";
  if (f.experience.trim().length < 10) return "Tell us about your experience so far.";
  return "";
};
