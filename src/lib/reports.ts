export const REPORT_REASONS = [
  { value: "harassment", label: "Harassment or abuse" },
  { value: "fraud_or_scam", label: "Fraud or scam" },
  { value: "off_platform_contact", label: "Asked to work or pay off-platform" },
  { value: "poor_conduct", label: "Unprofessional conduct" },
  { value: "spam", label: "Spam" },
  { value: "other", label: "Other" },
] as const;
export const reasonLabel = (v: string) => REPORT_REASONS.find(r => r.value === v)?.label ?? v;
