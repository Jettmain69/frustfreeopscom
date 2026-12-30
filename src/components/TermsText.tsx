import { TERMS_SCOPE, TERMS_SECTIONS, TERMS_UPDATED } from "@/lib/terms";

/** The full Terms of Service & Escrow Policy, used by the sign-in popup and /terms. */
export function TermsText() {
  return <div className="space-y-6">
    <div className="space-y-1 text-sm font-medium text-foreground">
      <p>{TERMS_UPDATED}</p>
      <p>{TERMS_SCOPE}</p>
    </div>
    {TERMS_SECTIONS.map(section => (
      <section key={section.title} className="space-y-3">
        <h2 className="text-base font-semibold text-foreground">{section.title}</h2>
        {section.items.filter(item => !item.bullet && !item.numbered).map(item => <p key={item.text} className="text-sm leading-6 text-muted-foreground">{item.text}</p>)}
        {section.table && <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full min-w-[560px] border-collapse text-left text-sm">
            <thead className="bg-muted/50 text-foreground"><tr>{section.table.headers.map(header => <th key={header} scope="col" className="border-b border-border p-3 font-semibold">{header}</th>)}</tr></thead>
            <tbody>{section.table.rows.map(row => <tr key={row[0]}>{row.map((cell, index) => <td key={`${row[0]}-${index}`} className="border-b border-border p-3 align-top text-muted-foreground last:border-b-0">{cell}</td>)}</tr>)}</tbody>
          </table>
        </div>}
        {section.items.some(item => item.numbered) && <ol className="list-decimal space-y-3 pl-5 text-sm leading-6 text-muted-foreground">
          {section.items.filter(item => item.numbered).map(item => <li key={item.text}>{item.text}</li>)}
        </ol>}
        {section.items.some(item => item.bullet) && <ul className="list-disc space-y-3 pl-5 text-sm leading-6 text-muted-foreground">
          {section.items.filter(item => item.bullet).map(item => <li key={item.text}>{item.text}
            {item.sub && <ul className="mt-2 list-[circle] space-y-2 pl-5">{item.sub.map(sub => <li key={sub}>{sub}</li>)}</ul>}
          </li>)}
        </ul>}
      </section>
    ))}
  </div>;
}
