import { TERMS_SECTIONS } from "@/lib/terms";

/** The full Terms of Service, used by the sign-in popup and the /terms page. */
export function TermsText() {
  return <div className="space-y-6">{TERMS_SECTIONS.map(section => (
    <section key={section.title} className="space-y-2">
      <h3 className="text-base font-semibold text-foreground">{section.title}</h3>
      {section.body.map(paragraph => <p key={paragraph} className="text-sm leading-6 text-muted-foreground">{paragraph}</p>)}
    </section>
  ))}</div>;
}
