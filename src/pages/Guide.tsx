import { Link } from "react-router-dom";
import { CreditCard, FilePlus2, Handshake, Scale, Undo2 } from "lucide-react";
import { Header } from "@/components/landing/Header";
import { Footer } from "@/components/landing/Footer";
import { SEO } from "@/components/SEO";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

const sections = [
  { id: "posting", icon: FilePlus2, title: "How posting works", intro: "For clients: from idea to a live task in a few minutes.", items: [
    { q: "How do I post a task?", a: ["Open Tasks, choose Post a Task, and add a title, a clear description, a category, your fixed price in US dollars and a deadline.", "The clearer the description, the faster a suitable worker shows interest. Say exactly what you expect to receive and in what format."] },
    { q: "When does my task go live?", a: ["As soon as your payment is confirmed. There is no team review or approval step in between.", "Until you pay, the task stays private: workers cannot see it and you can cancel it at no charge."] },
    { q: "Where do workers see my task?", a: ["On Home, the shared explorer every worker browses, with your title, description, price, deadline, posting time and a \"Project funded\" label. It also appears in your own Tasks list."] },
    { q: "Can I change a task after posting?", a: ["You can edit the title, description and deadline until the task goes live. The price is fixed once the task is posted."] },
  ] },
  { id: "applying", icon: Handshake, title: "How applying and locking works", intro: "For workers: how you get a task, and what happens once it is yours.", items: [
    { q: "How do I apply for a task?", a: ["Browse Home, open a task that fits your skills and choose I'm Interested. You will be asked to confirm you can complete it as described and on time.", "You need to be verified before you can show interest. Not for you? Choose Not Interested to hide a task from your list."] },
    { q: "How does the client choose a worker?", a: ["The client sees your profile: picture, bio, skills, experience, past work and ratings. They then accept or decline. A complete profile makes a real difference."] },
    { q: "What does \"locked\" mean?", a: ["When the client accepts you, the task is locked to you. No other worker can take it, the work timer starts and the task chat opens.", "Deliver before the timer or the deadline ends, whichever comes first. You will get reminders as the time runs down."] },
    { q: "How do I hand in my work?", a: ["Open the task and choose Submit Work. Add notes and either a secure link (https) or an uploaded file. The client is notified straight away."] },
  ] },
  { id: "payments", icon: CreditCard, title: "Payments and payouts", intro: "What clients pay, what workers earn, and how money moves.", items: [
    { q: "When does the client pay?", a: ["Before the task goes live. The client pays the task price plus a service fee, so every task a worker sees is already funded."] },
    { q: "What are the service fees?", a: ["Each side pays its own fee, based on the task price: under $20, 10% with a $1 minimum; $20 to under $100, 8%; $100 to under $500, 6%; $500 and above, 5%.", "The client's fee is added to the task price. The worker's fee is deducted from the task price when the work is approved."] },
    { q: "When does the worker get paid?", a: ["When the client approves the submitted work, the earnings are added to the worker's Wallet automatically."] },
    { q: "How do withdrawals work?", a: ["Workers withdraw from the Wallet to the payout method they set up during payout verification. The minimum withdrawal is $10, and payouts are sent automatically without a manual approval step."] },
  ] },
  { id: "disputes", icon: Scale, title: "Disputes", intro: "What to do when the work or the review does not go as expected.", items: [
    { q: "What can a client do with submitted work?", a: ["Approve it, ask for a revision with a note explaining what to change, or open a dispute if the work does not match the task."] },
    { q: "How long do I have to raise a dispute?", a: ["After approving work, the client has 48 hours to raise a dispute about that task. After that the task is final."] },
    { q: "How is a dispute decided?", a: ["Both sides can add evidence as secure links. Our team reviews the task, the messages and the evidence, then records a final decision on how the task price is split between client and worker.", "Keep all communication in the task chat. It is the record our team relies on."] },
    { q: "Someone is behaving badly. What should I do?", a: ["Use Report on that member's profile or task. Reports are private and reviewed by our team, and accounts that break the rules can lose access."] },
  ] },
  { id: "cancellation", icon: Undo2, title: "Cancellation policy", intro: "When a task can be cancelled and what is refunded.", items: [
    { q: "Can I cancel a task I have not paid for?", a: ["Yes, at no charge. It was never shown to workers, so there is nothing to refund."] },
    { q: "Can I cancel a paid task?", a: ["Yes, while it is open and no worker has been accepted or is waiting for your decision. A 5% service fee is deducted and the rest of the task price is refunded."] },
    { q: "What is Project Protection?", a: ["An optional add-on that costs 3% of the task price. With it, cancelling refunds the full task price, and you can still cancel after a worker has been accepted. The 3% protection fee itself is not refundable."] },
    { q: "How do refunds arrive?", a: ["Refunds are sent automatically to the payment method you used. Your bank or card provider decides how long it takes to appear."] },
  ] },
];

const Guide = () => (
  <div className="workspace-theme min-h-screen bg-background text-foreground">
    <SEO title="FAQ, Platform Guidelines & Tutorials | FrustFreeOps" description="How FrustFreeOps works: posting tasks, applying and locking, payments and payouts, disputes and the cancellation policy." path="/guide" />
    <Header />
    <main className="container px-6 pb-20 pt-32">
      <div className="mx-auto max-w-3xl">
        <p className="mb-3 text-sm font-medium text-muted-foreground">Help centre</p>
        <h1 className="text-3xl font-semibold sm:text-4xl">FAQ, Platform Guidelines &amp; Tutorials</h1>
        <p className="mt-4 leading-7 text-muted-foreground">Everything you need to post tasks or find work with confidence. Open a question to read the answer.</p>
        <nav aria-label="Guide topics" className="mt-8 flex flex-wrap gap-2">
          {sections.map(s => <a key={s.id} href={`#${s.id}`} className="rounded-full border border-border bg-card px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground">{s.title}</a>)}
        </nav>
        <div className="mt-12 space-y-12">
          {sections.map(section => (
            <section key={section.id} id={section.id} aria-labelledby={`${section.id}-heading`} className="scroll-mt-24">
              <div className="flex items-start gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><section.icon className="h-5 w-5" aria-hidden="true" /></span>
                <div className="min-w-0"><h2 id={`${section.id}-heading`} className="text-xl font-semibold">{section.title}</h2><p className="mt-1 text-sm text-muted-foreground">{section.intro}</p></div>
              </div>
              <Accordion type="multiple" className="mt-4 rounded-lg border border-border bg-card px-5">
                {section.items.map(item => (
                  <AccordionItem key={item.q} value={item.q} className="last:border-b-0">
                    <AccordionTrigger className="text-left text-base">{item.q}</AccordionTrigger>
                    <AccordionContent className="space-y-3 text-sm leading-6 text-muted-foreground">{item.a.map(p => <p key={p}>{p}</p>)}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </section>
          ))}
        </div>
        <div className="mt-12 rounded-lg border border-border bg-card p-6">
          <h2 className="text-lg font-semibold">Still have a question?</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">Read the full <Link to="/terms" className="text-primary underline underline-offset-4">Terms of Service</Link>, or sign in and open <Link to="/support" className="text-primary underline underline-offset-4">Support</Link> to send our team a message.</p>
        </div>
      </div>
    </main>
    <Footer />
  </div>
);

export default Guide;
