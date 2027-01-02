/**
 * Terms of Service & Escrow Policy, shared by the sign-in popup and /terms.
 * Source: the owner's FrustFreeOps Complete Legal Policies v5/v5.1 documents.
 */
export type TermsItem = { text: string; bullet?: boolean; numbered?: boolean; sub?: string[] };
export type TermsTable = { headers: string[]; rows: string[][] };
export type TermsSection = { title: string; items: TermsItem[]; table?: TermsTable };

export const TERMS_HEADING = "Terms of Service & Escrow Policy";
export const TERMS_UPDATED = "Effective: 1 January 2027";
export const TERMS_SCOPE = "Operated by: FrustFreeOps (\"Platform,\" \"we,\" \"us,\" or \"our\"), Udyam Registration No. UDYAM-KR-27-0054108, Haliyal, Karnataka, India.";

export const TERMS_SECTIONS: TermsSection[] = [
  {
    title: "1. Nature of the Platform",
    items: [
      { text: "FrustFreeOps operates an online marketplace that connects independent service providers (\"Professionals\") with individuals or businesses seeking services (\"Clients\"). FrustFreeOps is a technology venue only. We are not a party to any service contract between Clients and Professionals, nor do we employ Professionals or guarantee the quality, legality, or completion of any task." },
    ],
  },
  {
    title: "2. Third-Party Payment Processing & Fund Custody (Whop)",
    items: [
      { text: "All payment processing, fund holding, KYC verification, refunds, and payouts on FrustFreeOps are powered by Whop Inc. and its regulated financial partners (\"Payment Processor\")." },
      { text: "No Direct Custody by FrustFreeOps: FrustFreeOps does not directly hold, custody, or transmit user funds in its own bank accounts.", bullet: true },
      { text: "Subaccount Onboarding: To receive payouts, Professionals must complete onboarding and identity verification (KYC/AML) directly through Whop's connected account flow and agree to Whop's Seller Terms.", bullet: true },
    ],
  },
  {
    title: "3. Platform Fee Schedule (USD)",
    items: [
      { text: "Clients and Professionals each pay a separate service fee based on the agreed task price, calculated in USD and rounded to the nearest cent:" },
      { text: "Fee Calculation Example: On a $200.00 task, the Client pays $212.00 ($200.00 task price + $12.00 Client fee) at checkout, the Professional receives $188.00 ($200.00 task price minus $12.00 Professional fee), and FrustFreeOps retains $24.00 in combined platform fees.", bullet: true },
      { text: "No Cancellation or Protection Fees: FrustFreeOps charges no cancellation fee at any stage and no separate Project Protection fee.", bullet: true },
    ],
    table: {
      headers: ["Task Price (USD)", "Client Fee (Added at Checkout)", "Professional Fee (Deducted from Earnings)", "Combined Platform Cut"],
      rows: [
        ["Under $20", "10% (minimum $1.00)", "10% (minimum $1.00)", "20% (minimum $2.00)"],
        ["$20.00 – $99.99", "8%", "8%", "16%"],
        ["$100.00 – $499.99", "6%", "6%", "12%"],
        ["$500.00 and above", "5%", "5%", "10%"],
      ],
    },
  },
  {
    title: "4. Milestones, Revisions & Final Review Window",
    items: [
      { text: "Funding a Task: Before work begins, the Client funds the full task amount plus the applicable Client fee through Whop checkout. Funds are held securely by the Payment Processor until task completion or valid cancellation.", numbered: true },
      { text: "Milestone Phases (Progress Checkpoints): Individual milestone phases serve strictly as progress checkpoints rather than separate immediate payouts. Milestone phases carry no automatic approval timer—a Client who does not review an intermediate phase never approves that phase by default.", numbered: true },
      { text: "Revisions (2 Rounds per Milestone): Clients receive up to two (2) revision rounds per milestone within the originally agreed task scope. If both revision rounds are exhausted and the deliverables remain unresolved, the next step is opening a formal dispute—FrustFreeOps never forces automatic acceptance upon exhausted revisions.", numbered: true },
      { text: "Final Delivery Review (24-Hour Window): Once the Professional submits the final task delivery on the Platform, the Client has twenty-four (24) hours to Approve the delivery, Request an available Revision, or open a Dispute. If the Client takes no action within 24 hours of final submission, the work is approved automatically and funds are scheduled for release.", numbered: true },
    ],
  },
  {
    title: "5. Cancellation & Refund Policy",
    items: [
      { text: "Every refund on FrustFreeOps originates exclusively from a Client cancelling an eligible task; there is no separate \"request a refund\" button." },
      { text: "Before a Professional Is Assigned: While a task is open or interested Professionals are waiting, the Client may cancel for free and receive a full refund of both the task price and the Client platform fee.", bullet: true },
      { text: "After a Professional Is Assigned (Work in Progress): There is no cancellation fee. If the Professional has completed approved milestones in the milestone plan, the Professional is paid the value of those finished milestones (minus their applicable Professional fee) into their wallet, and the Client is refunded the remainder of the task price. If no milestones have been finished, the Client receives the full task price back.", bullet: true },
      { text: "When Cancellation Is Blocked: A Client cannot cancel a task while a submitted milestone is awaiting Client review, or once the final work has been delivered (at which point the Client's sole options are Approve, Request Revision, or Dispute).", bullet: true },
      { text: "Refund Execution via Whop: Refund amounts are calculated automatically by the Platform backend and issued via Whop back to the Client's original payment method under a unique idempotent refund ID to prevent duplicate refunds. A refund is marked complete only upon Whop confirmation (or logged as failed for manual review if refused by Whop).", bullet: true },
    ],
  },
  {
    title: "6. Dispute Resolution Policy & Chargebacks",
    items: [
      { text: "When a task cannot be resolved directly, either party may raise a formal dispute subject to the following rules:" },
      { text: "Eligibility & Timing (Client): A Client may raise a dispute during review of submitted work or up to forty-eight (48) hours after manually approving final delivery. A Client cannot dispute work that was approved automatically after 24 hours without a review, nor any task that already has a resolved dispute decision.", bullet: true },
      { text: "Eligibility & Timing (Professional): A Professional may raise a dispute while the task is in progress or awaiting Client review.", bullet: true },
      { text: "Submission Requirements & Evidence: Both parties must submit a written reason (between 10 and 2,000 characters for Professionals). Once flagged as Disputed, both sides are notified and may upload supporting evidence (links, photos, screenshots, and documents). FrustFreeOps administrators review all submitted evidence alongside workspace chat logs, uploaded files, revision history, and any meeting recordings.", bullet: true },
      { text: "Final Administrative Outcomes: An authorized FrustFreeOps administrator issues one of three binding outcomes: (a) Release (100% of the task price released to the Professional, minus Professional fee), (b) Refund (100% of the task price refunded to the Client), or (c) Split (a custom split in exact cents summing to the full task price, guided by milestone plan values). Each decision records an optional note, marks the task Resolved, is logged permanently with the administrator's name, and cannot be edited or deleted.", bullet: true },
      { text: "Chargebacks: Initiating a bank or card chargeback outside the Platform's dispute resolution process violates these Terms. Users are liable for any chargeback fees or reversed amounts assessed by Whop resulting from their transactions.", bullet: true },
    ],
  },
  {
    title: "7. Taxes, Limitation of Liability & Governing Law",
    items: [
      { text: "Users are solely responsible for reporting and paying any income taxes, GST, VAT, or withholding taxes applicable in their respective jurisdictions, and Professionals must submit valid tax forms (such as W-8BEN, W-9, or local equivalents) to Whop. To the maximum extent permitted by law, FrustFreeOps shall not be liable for indirect, incidental, or consequential damages. These Terms are governed by the laws of India, with exclusive jurisdiction in the courts of Karnataka, India." },
      { text: "Contact: reach@frustfreeops.com" },
    ],
  },
];

export const TERMS_DECLINED_MESSAGE = "You were signed out because you declined the Terms of Service. You must accept them to use FrustFreeOps — sign in again whenever you are ready.";

/** The welcome shown once, right after a member accepts the terms. The owner's exact wording, the same for every role. */
export const WELCOME = {
  title: "Welcome to FrustFreeOps!",
  tagline: "Your next move starts here.",
  paragraphs: [
    "FrustFreeOps connects clients with skilled independent professionals to get things done efficiently, without the overhead of traditional hiring or long-term commitments.",
    "Whether you're here to outsource a task or find opportunities to showcase your skills, FFO gives you the flexibility to work on your terms.",
    "Explore the platform, discover its possibilities, and get started!",
  ],
} as const;

/** A signed-in account sees the terms popup until its acceptance time is stored. */
export const needsTermsAcceptance = (profile: { terms_accepted_at?: string | null } | null | undefined) => Boolean(profile) && !profile?.terms_accepted_at;
