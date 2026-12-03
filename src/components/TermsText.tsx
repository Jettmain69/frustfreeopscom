import { TERMS_SCOPE, TERMS_SECTIONS } from "@/lib/terms";

/** The full Terms of Service, used by the sign-in popup and the /terms page. */
export function TermsText() {
  return <div className="space-y-6">
    <p className="text-sm font-medium text-foreground">{TERMS_SCOPE}</p>
    {TERMS_SECTIONS.map(section => (
      <section key={section.title} className="space-y-2">
        <h3 className="text-base font-semibold text-foreground">{section.title}</h3>
        {section.items.filter(item => !item.bullet).map(item => <p key={item.text} className="text-sm leading-6 text-muted-foreground">{item.text}</p>)}
        {section.items.some(item => item.bullet) && <ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-muted-foreground">
          {section.items.filter(item => item.bullet).map(item => <li key={item.text}>{item.text}
            {item.sub && <ul className="mt-2 list-[circle] space-y-2 pl-5">{item.sub.map(sub => <li key={sub}>{sub}</li>)}</ul>}
          </li>)}
        </ul>}
      </section>
    ))}
  </div>;
}
