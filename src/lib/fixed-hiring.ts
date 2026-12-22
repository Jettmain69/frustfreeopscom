import { isSecureLink } from "./links";

export const requiresSelection = (price: number | null) => price !== null && price >= 400;

// Match the database check. Booking services can use custom domains.
export const bookingPage = (url: string) => isSecureLink(url) && url.trim().length <= 2048 &&
  !/^https:\/\/(meet\.google\.com([/:]|$)|([^/]+\.)?zoom\.us\/(j|my|s)\/|calendar\.google\.com\/calendar\/(embed|u\/[0-9]+\/r|r|ical))/i.test(url.trim());

export type ApplicationStatus = "applied" | "shortlisted" | "selected" | "not selected" | "declined";
export type BoardHiring = { call: boolean; status: ApplicationStatus | null };
export type Applicant = { worker: string; name: string; note: string | null; status: ApplicationStatus };
export type Project = {
  owner: boolean; title: string; price: number; open: boolean;
  call: boolean; url: string | null; applicants: Applicant[];
};
