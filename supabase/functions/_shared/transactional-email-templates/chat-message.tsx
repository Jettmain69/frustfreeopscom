import * as React from 'npm:react@18.3.1'
import type { TemplateEntry } from './registry.ts'
import { NoticeEmail, oneLine } from './layout.tsx'

interface Props { title?: string; message?: string; path?: string }

// The message itself stays inside the app; the email only says there is one.
const Email = ({ title, message, path }: Props) => (
  <NoticeEmail
    preview={title ? `New message about ${oneLine(title)}` : 'You have a new message'}
    heading="You have a new message"
    lines={[title ? `About: ${oneLine(title, 200)}` : '', message || 'Open the conversation to read and reply.']}
    buttonLabel="Open the conversation"
    path={path}
  />
)

export const template = {
  component: Email,
  subject: (d: Record<string, any>) => (d.title ? `New message about ${oneLine(d.title, 80)}` : 'You have a new message on FrustFreeOps'),
  displayName: 'New chat message',
  previewData: { title: 'Logo redesign for a bakery', message: 'Asha sent you a message. Open the task chat to read and reply.', path: '/dashboard' },
} satisfies TemplateEntry
