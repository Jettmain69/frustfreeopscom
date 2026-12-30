import { PRIVACY_CONTROLLER, PRIVACY_SECTIONS, PRIVACY_UPDATED } from "@/lib/privacy";

/** The supplied Privacy Policy plus the platform's current service disclosures. */
export function PrivacyText() {
  return <div className="space-y-8">
    <div className="space-y-1 text-sm font-medium text-foreground">
      <p>{PRIVACY_UPDATED}</p>
      <p>{PRIVACY_CONTROLLER}</p>
    </div>
    {PRIVACY_SECTIONS.map(section => <section key={section.title} className="space-y-3">
      <h2 className="text-xl font-semibold text-foreground">{section.title}</h2>
      {section.items.some(item => item.bullet) ? <ul className="list-disc space-y-3 pl-5">
        {section.items.map(item => <li key={item.text}>{item.text}</li>)}
      </ul> : section.items.map(item => <p key={item.text}>{item.text}</p>)}
    </section>)}
    <section className="space-y-3">
      <h2 className="text-xl font-semibold text-foreground">Platform services and records</h2>
      <p>Lovable Cloud stores your account information, profile details, optional country and work preferences, terms acceptance and acceptance time, tasks, submissions, uploaded files, messages, ratings, and wallet and payout records. These records support your account and marketplace activity. Sign-in session information is stored in your browser to keep you signed in. Task participants and authorised administrators can access information according to their marketplace permissions.</p>
      <p>Current identity verification and payout onboarding are completed through Whop. Any identity evidence submitted through an earlier FrustFreeOps verification flow remains in private storage and can be read by the account owner and authorised staff.</p>
    </section>
    <section className="space-y-3">
      <h2 className="text-xl font-semibold text-foreground">Visitor analytics</h2>
      <p>We record clicks and other actions for every visitor, unless your browser sends a Global Privacy Control signal.</p>
      <p>We count basic visit statistics for every visitor: pages visited, time on page, page speed and errors. This uses no cookies and doesn’t identify you.</p>
      <p>Our analytics also records where visitors came from, their country, browser, operating system and device type. It stores nothing on your device, doesn’t keep IP addresses and doesn’t identify visitors. Detailed data is kept for 90 days and daily summaries for a year.</p>
      <p>Lovable collects this data for us. <a href="https://lovable.dev/privacy" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">Lovable’s privacy policy</a> explains how it handles it.</p>
    </section>
    <section className="space-y-3">
      <h2 className="text-xl font-semibold text-foreground">Hosting, fonts and communications</h2>
      <p>Our hosting provider sets one strictly necessary cookie. It makes sure every page you load comes from the same version of the site. It holds no information about you and expires within 7 days.</p>
      <p>Fonts are loaded from Google Fonts. Your browser connects to Google to download them, sharing connection information such as your IP address and browser request details with Google.</p>
      <p>Transactional emails are sent through Lovable’s email service to the address on your account. The service receives the recipient address and the notification details needed to send the email.</p>
      <p>If you enable push notifications, your browser’s push service receives the device subscription and notification needed to deliver it. You can turn this off per device in Settings.</p>
    </section>
  </div>;
}
