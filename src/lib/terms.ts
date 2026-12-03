/** Terms of Service text, shared by the sign-in popup and the public /terms page so they cannot drift. */
export const TERMS_SECTIONS: { title: string; body: string[] }[] = [
  { title: "1. About these terms", body: [
    "FrustFreeOps is an online marketplace where clients post fixed-price tasks and independent workers complete them. These terms apply to everyone who creates an account or uses the platform.",
    "By accepting these terms you confirm that you are at least 18 years old, that the details you give us are accurate, and that you will use the platform only as described here. If you do not agree, you cannot use the platform.",
  ] },
  { title: "2. Your account", body: [
    "You are responsible for keeping your sign-in details private and for everything done through your account. One person or business may hold one account; that account can be used as a client, as a worker, or both.",
    "We may pause or revoke access to an account that breaks these terms, harms other members, or puts payments at risk.",
  ] },
  { title: "3. Marketplace role", body: [
    "FrustFreeOps provides the tools to post, find, pay for and deliver tasks. We are not a party to the agreement between a client and a worker, we do not employ workers, and we do not guarantee the quality, timing or result of any task.",
    "Workers are independent freelancers. Nothing on the platform creates employment, a monthly retainer, job security, a partnership or an agency relationship between a worker and a client, or between any member and FrustFreeOps.",
  ] },
  { title: "4. Posting tasks (clients)", body: [
    "A task must describe real work clearly, with a fixed price in US dollars and a deadline. Tasks must be lawful and must not ask for anything harmful, deceptive or infringing.",
    "A task becomes visible to workers only after its payment is confirmed. When a worker shows interest you review their profile and accept or decline them; accepting assigns the task to that worker and starts the work timer.",
  ] },
  { title: "5. Taking tasks (workers)", body: [
    "Show interest only in tasks you are confident you can complete as described and on time. Once a client accepts you, the task is locked to you and you must deliver the work through the platform before the timer or deadline ends.",
    "Workers must pass verification before they can show interest in tasks, be selected, or withdraw earnings. Work you submit must be your own and must not infringe anyone else's rights.",
  ] },
  { title: "6. Payments, fees and payouts", body: [
    "All prices are in US dollars and payments are processed by our payment partner. Clients pay the task price plus a client service fee before the task goes live. Workers receive the task price minus a worker service fee once the client approves the work.",
    "Each side's service fee depends on the task price: under $20, 10% with a $1 minimum; $20 to under $100, 8%; $100 to under $500, 6%; $500 and above, 5%.",
    "Approved earnings are added to the worker's wallet. Withdrawals have a $10 minimum and are sent to the payout method the worker set up with our payment partner. You are responsible for any taxes due on what you earn or spend.",
  ] },
  { title: "7. Reviewing work and disputes", body: [
    "When a worker submits work, the client can approve it, ask for a revision, or open a dispute. After approval, the client has 48 hours to raise a dispute about that task.",
    "Both sides can add evidence to a dispute. Our team reviews the task record, messages and evidence and records a final decision on how the task price is split. Decisions on disputes are final.",
  ] },
  { title: "8. Cancellations and refunds", body: [
    "A task that has not been paid for can be cancelled at no charge. A paid task that no worker has been accepted for can be cancelled, with a 5% service fee deducted from the refund.",
    "Project Protection is optional and costs 3% of the task price. With it, the full task price is refunded on cancellation, including after a worker has been accepted; the protection fee itself is not refundable. Refunds return to the original payment method.",
  ] },
  { title: "9. Conduct", body: [
    "Keep communication, delivery and payment for a task on the platform. Do not ask for or share contact or payment details to move a task elsewhere, and do not harass, mislead or discriminate against other members.",
    "Ratings must be honest and based on the task. You can report a member who breaks these rules, and reports are reviewed privately by our team.",
  ] },
  { title: "10. Your content", body: [
    "You keep ownership of what you upload. You give FrustFreeOps permission to store and display it as needed to run the platform. Unless the client and worker agree otherwise in writing, the rights in approved, paid work pass to the client.",
  ] },
  { title: "11. Liability", body: [
    "The platform is provided as it is. To the extent the law allows, FrustFreeOps is not liable for indirect or consequential losses, or for losses caused by another member, and our total liability for a task is limited to the fees we received for that task.",
  ] },
  { title: "12. Changes to these terms", body: [
    "We may update these terms as the platform develops. When a change is significant we will tell you in the app, and continuing to use the platform after that means you accept the updated terms.",
  ] },
];

export const TERMS_DECLINED_MESSAGE = "You were signed out because you declined the Terms of Service. You must accept them to use FrustFreeOps — sign in again whenever you are ready.";

const WELCOME = {
  client: "Welcome to FFO — save on monthly retainers, no job security to provide to anyone, just get your tasks done by outsourcing to freelancers in time. Please explore the platform to get familiar.",
  worker: "Welcome to FFO — freedom to work from anywhere, anytime, and earn with no monthly job stress.",
};

/** The welcome shown once, right after a member accepts the terms. */
export const welcomeMessageFor = (role: string | null | undefined) => (role === "worker" ? WELCOME.worker : WELCOME.client);

/** A signed-in account sees the terms popup until its acceptance time is stored. */
export const needsTermsAcceptance = (profile: { terms_accepted_at?: string | null } | null | undefined) => Boolean(profile) && !profile?.terms_accepted_at;
