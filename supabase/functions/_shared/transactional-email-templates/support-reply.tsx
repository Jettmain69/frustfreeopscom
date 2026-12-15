import * as React from 'npm:react@18.3.1'
import type { TemplateEntry } from './registry.ts'
import { NoticeEmail, oneLine } from './layout.tsx'

interface Props { ticketCode?: string; subject?: string }

const Email = ({ ticketCode, subject }: Props) => (
  <NoticeEmail
    preview={ticketCode ? `Customer support replied to ticket ${oneLine(ticketCode, 40)}` : 'Customer support replied to your ticket'}
    heading="Customer support replied"
    lines={[
      ticketCode ? `Ticket: ${oneLine(ticketCode, 40)}` : '',
      subject ? `Subject: ${oneLine(subject, 200)}` : '',
      'Our support team has replied to your ticket. Open Customer support to read the reply.',
    ]}
    buttonLabel="Open Customer support"
    path="/support"
    note="You are receiving this because you contacted FrustFreeOps customer support."
  />
)

export const template = {
  component: Email,
  subject: (d: Record<string, any>) => (d.ticketCode ? `Reply to your support ticket ${oneLine(d.ticketCode, 40)}` : 'Reply to your support ticket'),
  displayName: 'Customer support reply',
  previewData: { ticketCode: 'FFO-1042', subject: 'Payout has not arrived' },
} satisfies TemplateEntry
