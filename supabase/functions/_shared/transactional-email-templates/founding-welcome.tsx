import * as React from 'npm:react@18.3.1'
import type { TemplateEntry } from './registry.ts'
import { NoticeEmail, oneLine } from './layout.tsx'

interface Props { firstName?: string; membershipId?: string }

// Sent once when a founding membership is awarded. Wording is the owner's, word for word.
const Email = ({ firstName, membershipId }: Props) => (
  <NoticeEmail
    preview="Welcome to the Founding 1,000."
    heading="Welcome to the Founding 1,000."
    lines={[
      `Hi ${oneLine(firstName, 60) || 'there'},`,
      "We're excited to have you as one of the earliest members of FrustFreeOps.",
      membershipId ? `Your Founding Member ID is ${oneLine(membershipId, 20)}.` : '',
      'Your membership includes:',
      '• A personalised digital membership card.',
      '• A permanent Founding Member profile badge.',
      '• Early access to selected features.',
      'Thank you for being part of our journey from the beginning.',
    ]}
    buttonLabel="View My Membership Card"
    path="/settings#founding-membership"
    note="The FrustFreeOps Team"
  />
)

export const template = {
  component: Email,
  subject: "You're officially a FrustFreeOps Founding Member!",
  displayName: 'Founding Member welcome',
  previewData: { firstName: 'Sukesh', membershipId: 'FFO-C-0001' },
} satisfies TemplateEntry
