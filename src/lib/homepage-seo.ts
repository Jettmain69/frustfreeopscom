/** Shared visible copy and search annotations; never invent ratings or live counts. */
export const SITE_URL = 'https://frustfreeops.com';
export const HOMEPAGE_TITLE = 'FrustFreeOps | Hire a Professional. Find Paid Work.';
export const HOMEPAGE_DESCRIPTION = 'Post a task and compare interested professionals, or explore projects that match your skills on the FrustFreeOps task marketplace. No monthly retainers.';
export const HOMEPAGE_FAQS = [
  { question: 'Is FrustFreeOps free to join?', answer: 'Yes. Clients and Professionals can create a free account without a card. Project payments and service fees are separate from joining, and are shown before you pay. Optional Client Pro features require a subscription.' },
  { question: 'Do I need a monthly retainer?', answer: 'No. FrustFreeOps is a project marketplace, not an agency retainer. Clients define the work, budget and deadline for each project, and Professionals choose projects that match their skills.' },
  { question: 'How do I choose a Professional?', answer: 'Post your project and review interested Professionals. Compare their profiles, past work and ratings before accepting someone. Joining or expressing interest does not guarantee selection or work.' },
  { question: 'What is a Project Blueprint?', answer: 'A Project Blueprint is a structured plan with milestones and deliverables for fixed-price projects. Milestones help define scope and track progress; they do not release separate payments. Hourly projects use their own progress and hours-review process.' },
  { question: 'When do Clients pay and Professionals earn?', answer: 'Standard fixed-price projects go live after the Client pays the project price and service fee. Professionals earn when work is approved, with applicable fees deducted. Hourly projects follow a separate approved-hours payment process.' },
  { question: 'When can Professionals withdraw their earnings?', answer: 'Withdrawal depends on payout verification, the original payment becoming available, and the saved payout method’s limits. The platform minimum is $5, but your bank or payout method may require more. Your Wallet shows confirmed availability information when it is provided; approval does not mean an immediate bank transfer.' },
  { question: 'What does Founding 1,000 membership include?', answer: 'The Founding 1,000 programme recognises early members with a personal membership card and permanent number, subject to qualification and availability. It is separate from Pro and does not guarantee work, free Pro, fee exemptions or ownership.' },
] as const;

export type HomepageStep = { title: string; text: string };
export const homepageStructuredData = (clients: readonly HomepageStep[], professionals: readonly HomepageStep[], categories: readonly { name: string }[]) => ({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebPage', '@id': `${SITE_URL}/#webpage`, url: `${SITE_URL}/`, name: HOMEPAGE_TITLE, description: HOMEPAGE_DESCRIPTION, isPartOf: { '@id': `${SITE_URL}/#website` }, about: { '@id': `${SITE_URL}/#organization` } },
    { '@type': 'FAQPage', '@id': `${SITE_URL}/#faq`, url: `${SITE_URL}/#faq`, isPartOf: { '@id': `${SITE_URL}/#webpage` }, mainEntity: HOMEPAGE_FAQS.map(faq => ({ '@type': 'Question', name: faq.question, acceptedAnswer: { '@type': 'Answer', text: faq.answer } })) },
    ...[
      { id: 'for-clients', name: 'Get the Right Work Done.', steps: clients },
      { id: 'for-freelancers', name: 'Turn Your Skills into Opportunities.', steps: professionals },
    ].map(flow => ({ '@type': 'HowTo', '@id': `${SITE_URL}/#${flow.id}`, name: flow.name, step: flow.steps.map((step, index) => ({ '@type': 'HowToStep', position: index + 1, name: step.title, text: step.text, url: `${SITE_URL}/#${flow.id}` })) })),
    { '@type': 'ItemList', '@id': `${SITE_URL}/#categories`, name: 'Explore Popular Categories', numberOfItems: categories.length, itemListElement: categories.map((category, index) => ({ '@type': 'ListItem', position: index + 1, name: category.name })) },
  ],
});
