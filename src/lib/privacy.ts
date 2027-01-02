/** Privacy Policy wording supplied in the owner's Complete Legal Policies v5/v5.1 documents. */
export type PrivacyItem = { text: string; bullet?: boolean };
export type PrivacySection = { title: string; items: PrivacyItem[] };

export const PRIVACY_UPDATED = "Effective: 1 January 2027";
export const PRIVACY_CONTROLLER = "Data Controller: FrustFreeOps (Haliyal, Karnataka, India)";

export const PRIVACY_SECTIONS: PrivacySection[] = [
  {
    title: "1. Information We Collect",
    items: [
      { text: "Account Information: Name, email address (reach@frustfreeops.com for support), username, profile details, and workspace communications.", bullet: true },
      { text: "Workspace & Dispute Records: Task milestones, revision logs, approval/cancellation/dispute timestamps, uploaded evidence files, meeting recordings (if used), payout/refund IDs, and platform fee records. We do not collect or store full credit card numbers, bank login credentials, or government ID documents—these are collected and processed securely by Whop Inc.", bullet: true },
    ],
  },
  {
    title: "2. How We Use Your Information",
    items: [
      { text: "To operate the marketplace, match Clients and Professionals, and manage milestone checkpoints, revision counts, cancellations, and review timers.", bullet: true },
      { text: "To investigate and permanently adjudicate platform disputes and instruct Whop to execute releases, splits, or refunds.", bullet: true },
      { text: "To prevent fraud, enforce our Terms of Service, and comply with Indian and international legal obligations.", bullet: true },
    ],
  },
  {
    title: "3. Sharing Data with Third Parties & Security",
    items: [
      { text: "We share necessary account and transaction identifiers with Whop Inc. (to process payments, KYC/AML, refunds, and payouts) and bound cloud/email infrastructure providers. We never sell your personal data. Data is protected using HTTPS/TLS encryption and strict access controls." },
    ],
  },
  {
    title: "4. Your Rights & Contact",
    items: [
      { text: "Depending on your location (including under India's DPDP Act, GDPR, or CCPA), you may request access to, correction of, or deletion of your personal data by emailing reach@frustfreeops.com." },
    ],
  },
];
