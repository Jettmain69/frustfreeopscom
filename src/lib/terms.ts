/**
 * Terms of Service text, shared by the sign-in popup and the public /terms page so they cannot drift.
 * This is the owner's draft, copied word for word from his document; replace it only with text he supplies.
 */
export type TermsItem = { text: string; bullet?: boolean; sub?: string[] };
export const TERMS_HEADING = "FrustFreeOps — Terms of Service (Draft)";
export const TERMS_SCOPE = "Effective for all Clients and Workers using the FrustFreeOps platform";
export const TERMS_SECTIONS: { title: string; items: TermsItem[] }[] = [
  {
    "title": "1. Who this agreement is between",
    "items": [
      {
        "text": "These Terms of Service (\"Terms\") are an agreement between you (\"User,\" whether acting as a \"Client\" or a \"Worker\") and FrustFreeOps (\"Platform,\" \"we,\" \"us\"). By checking the agreement box and creating an account, you agree to be bound by these Terms."
      }
    ]
  },
  {
    "title": "2. What the Platform is and isn't",
    "items": [
      {
        "text": "FrustFreeOps is a marketplace that connects Clients who need tasks completed with Workers who complete them for payment.",
        "bullet": true
      },
      {
        "text": "The Platform is not an employer of Workers and does not employ Clients. Workers are independent contractors providing services directly to Clients, not to the Platform.",
        "bullet": true
      },
      {
        "text": "The Platform facilitates payment collection, escrow holding, and payout, and provides dispute resolution as described below, but is not a party to the underlying work arrangement between Client and Worker.",
        "bullet": true
      }
    ]
  },
  {
    "title": "3. Account verification (KYC)",
    "items": [
      {
        "text": "Workers must complete identity verification (KYC) through our payment partner before they can withdraw funds. We strongly recommend completing this before locking your first task, since withdrawal will not be possible until it's done.",
        "bullet": true
      },
      {
        "text": "Clients may be asked to verify their identity or payment method before posting tasks above certain value thresholds.",
        "bullet": true
      },
      {
        "text": "The Platform reserves the right to suspend any account that fails or refuses verification.",
        "bullet": true
      }
    ]
  },
  {
    "title": "4. Posting and completing tasks",
    "items": [
      {
        "text": "Clients post tasks with a fixed price, clear description, and deadline (for Standard tasks under $400), or a price finalized after a scheduled call (for High-Value tasks of $400 or more, where this feature is active — see Section 5A). Once a price is set, it is final unless the Client cancels before the task is locked or reserved.",
        "bullet": true
      },
      {
        "text": "For Standard tasks, a Free-plan Client's task is locked instantly to the first interested Worker. A Pro-plan Client reviews interested Workers and may accept or decline, with no fixed countdown. Locking (or reserving, for High-Value tasks) a task is a commitment to complete it by the stated deadline.",
        "bullet": true
      },
      {
        "text": "If a Worker fails to submit work before the lock expires, the lock is released and the task returns to the open task feed.",
        "bullet": true
      },
      {
        "text": "Submitted work must match the task description. Clients may approve, request a revision, or raise a dispute.",
        "bullet": true
      },
      {
        "text": "If the Client does not review submitted work within 24 hours (by approving it, requesting a revision or modification, or raising a dispute), the work is approved automatically and the funds are transferred to the Worker's account. The Platform is not accountable for an approval made this way, and no further revision or modification will be allowed on that task.",
        "bullet": true
      },
      {
        "text": "A single User account may hold both Client and Worker roles and may switch between them. These Terms apply to that User in whichever capacity they are acting at the time.",
        "bullet": true
      }
    ]
  },
  {
    "title": "5. Payments and escrow",
    "items": [
      {
        "text": "When a Client funds a task, payment is held by the Platform (via our payment processor) until the Client approves the completed work.",
        "bullet": true
      },
      {
        "text": "Upon approval, the Worker's share (task price minus the Platform's commission) is released to the Worker's verified payout account. The Platform's commission is also deducted from the Client's payment at this time, per the fee schedule shown at checkout.",
        "bullet": true
      },
      {
        "text": "Workers may set a withdrawal preference (instant, weekly, or monthly) in their account settings. Instant withdrawals may carry an additional processing fee, disclosed at the time of request.",
        "bullet": true
      },
      {
        "text": "All payments, escrow holding, and payouts are processed through our designated payment partner. Users must comply with that partner's own verification and payout requirements.",
        "bullet": true
      },
      {
        "text": "Worker payouts are processed automatically through our payment partner once released. A minimum withdrawal amount (currently $10) applies. If a payout attempt fails, the reserved amount is automatically returned to the Worker's in-Platform balance.",
        "bullet": true
      }
    ]
  },
  {
    "title": "5A. Cancellation and High-Value Task Fees",
    "items": [
      {
        "text": "Platform status note: as of this version, only Standard tasks (under $400) are active. High-Value scheduled tasks ($400+) and the associated fees described below are not yet enabled and will take effect only once announced on the Platform."
      },
      {
        "text": "Tasks under $400 (\"Standard\"): A Client may cancel a task at no charge at any time before a Worker is assigned, including after Workers have expressed interest; the task price and the platform fee paid at posting are refunded. Once a Worker is assigned, the Client may still cancel until the final work is delivered, and no cancellation fee is charged. If the Worker has completed milestones, their value under the milestone plan is paid to the Worker, less the Worker's platform commission, and the remainder of the task price is refunded; if no milestone has been completed, the full task price is refunded.",
        "bullet": true
      },
      {
        "text": "Tasks of $400 or more (\"Scheduled\"): These require a scheduled call between the Client and a Worker before a price is finalized.",
        "bullet": true,
        "sub": [
          "Before scheduling a call, the Client must add and authorize a valid payment method on file with the Platform.",
          "After the call, the Client enters a finalized price for the task.",
          "Cancelling the task after a price has been finalized — whether before or after payment is completed — incurs a mandatory 5% service fee, charged to the Client's authorized payment method. This fee covers the Platform's matching, scheduling, and call services already provided, and the Worker's time already spent.",
          "This 5% fee applies even if the Client does not complete payment and instead attempts to proceed with the Worker outside the Platform. Scheduling a call on the Platform constitutes agreement to this fee if payment is not completed within [X days] of the finalized price being entered.",
          "[Note: the enforceability of a fee charged without full payment varies by country and depends on how clearly it is disclosed to the Client at the point of booking a call, not only in this document. This clause requires legal review before enforcement, and the fee must be disclosed again at the moment of booking, not only here.]"
        ]
      },
      {
        "text": "Regardless of task value, all work, communication, and payment must stay on the Platform per Section 7 (No circumvention).",
        "bullet": true
      }
    ]
  },
  {
    "title": "6. Confidentiality (applies to Workers)",
    "items": [
      {
        "text": "Workers may be given access to a Client's business information, data, documents, or other materials in the course of completing a task (\"Client Information\").",
        "bullet": true
      },
      {
        "text": "Workers agree to:",
        "bullet": true,
        "sub": [
          "Use Client Information only to complete the assigned task.",
          "Not copy, share, publish, sell, or disclose Client Information to any third party, for any reason, at any time, including after the task is completed or the Worker leaves the Platform.",
          "Not retain Client Information beyond what's needed to complete and support the task."
        ]
      },
      {
        "text": "Both parties may connect the working documents through a shared source (for example Git, or a shared document or drive) where the Client and the Worker can both review the work and any edits made to it. Access to such a source is given only for the task, stays covered by this confidentiality obligation, and its link is shared through the Platform.",
        "bullet": true
      },
      {
        "text": "Violation of this confidentiality obligation is a serious breach of these Terms. The Platform reserves the right to immediately suspend or permanently remove a Worker's account, withhold pending payments pending investigation, and pursue or support legal action available to the affected Client and/or the Platform under applicable law. (Note: the specific legal remedies available depend on the Worker's and Client's countries and the nature of the breach — a lawyer should confirm what can actually be enforced and how this clause should be worded for different jurisdictions.)",
        "bullet": true
      }
    ]
  },
  {
    "title": "7. No circumvention — keep it on the Platform",
    "items": [
      {
        "text": "Clients and Workers agree to conduct all task-related communication, file sharing, and payment exclusively through the Platform's messaging and payment systems.",
        "bullet": true
      },
      {
        "text": "Attempting to move communication, payment, or the working relationship outside the Platform to avoid fees, verification, or dispute protection is prohibited and may result in suspension of one or both accounts involved.",
        "bullet": true
      },
      {
        "text": "No contact details (such as phone numbers, email addresses, social media or messaging handles) and no payment details (such as bank, card, UPI or wallet details) may be shared between Clients and Workers. For any violation, a considerable amount will be deducted and the account will be suspended.",
        "bullet": true
      },
      {
        "text": "Keeping all communication on-Platform is also what allows us to review evidence fairly if a dispute arises — conversations or payments made outside the Platform cannot be verified or protected by us.",
        "bullet": true
      }
    ]
  },
  {
    "title": "8. Disputes",
    "items": [
      {
        "text": "If either party is dissatisfied with a submission, they may raise a dispute through the Platform rather than resolving it privately or withholding payment unilaterally.",
        "bullet": true
      },
      {
        "text": "The Platform will review the task description, submitted work, and the full in-Platform message history between the parties.",
        "bullet": true
      },
      {
        "text": "The Platform's decision on fund release, refund, or partial payment is final and binding as between the Client and Worker with respect to funds held in escrow by the Platform. This does not limit either party's independent legal rights outside the Platform's escrow decision, where applicable under local law.",
        "bullet": true
      }
    ]
  },
  {
    "title": "9. Prohibited tasks",
    "items": [
      {
        "text": "Users may not post, accept, or complete tasks that violate applicable law or the prohibited/restricted business and activity categories of our payment partner. [Insert/maintain a reference list matching your payment processor's current prohibited and restricted categories, and review it periodically since these lists can change.]",
        "bullet": true
      }
    ]
  },
  {
    "title": "10. Account suspension and termination",
    "items": [
      {
        "text": "The Platform may suspend or terminate any account for violation of these Terms, including confidentiality breaches, circumvention, fraud, or posting/accepting prohibited tasks.",
        "bullet": true
      },
      {
        "text": "Funds held in escrow at the time of suspension will be handled per the dispute process above.",
        "bullet": true
      }
    ]
  },
  {
    "title": "11. Limitation of liability",
    "items": [
      {
        "text": "The Platform is not liable for the quality, legality, or outcome of work performed between Clients and Workers, except as expressly stated in these Terms regarding escrow and dispute handling.",
        "bullet": true
      },
      {
        "text": "[A lawyer should draft a full limitation-of-liability clause appropriate for your legal entity and the jurisdictions you operate in.]",
        "bullet": true
      }
    ]
  },
  {
    "title": "12. Governing law",
    "items": [
      {
        "text": "[To be completed with your company's registered jurisdiction once established — this affects how enforceable several clauses above actually are, especially confidentiality and dispute decisions, for international Users.]",
        "bullet": true
      }
    ]
  },
  {
    "title": "13. Changes to these Terms",
    "items": [
      {
        "text": "We may update these Terms from time to time. Continued use of the Platform after changes take effect constitutes acceptance of the updated Terms.",
        "bullet": true
      }
    ]
  },
  {
    "title": "Acceptance",
    "items": [
      {
        "text": "By checking \"I agree to the Terms of Service\" and creating an account, you confirm you have read, understood, and agree to be bound by these Terms."
      }
    ]
  }
];

export const TERMS_DECLINED_MESSAGE = "You were signed out because you declined the Terms of Service. You must accept them to use FrustFreeOps — sign in again whenever you are ready.";

/** The welcome shown once, right after a member accepts the terms. The owner's exact wording, the same for every role. */
export const WELCOME = {
  title: "Welcome to FrustFreeOps!",
  tagline: "Your next move starts here.",
  paragraphs: [
    "FrustFreeOps connects clients with skilled independent workers to get things done efficiently, without the overhead of traditional hiring or long-term commitments.",
    "Whether you're here to outsource a task or find opportunities to showcase your skills, FFO gives you the flexibility to work on your terms.",
    "Explore the platform, discover its possibilities, and get started!",
  ],
} as const;

/** A signed-in account sees the terms popup until its acceptance time is stored. */
export const needsTermsAcceptance = (profile: { terms_accepted_at?: string | null } | null | undefined) => Boolean(profile) && !profile?.terms_accepted_at;
