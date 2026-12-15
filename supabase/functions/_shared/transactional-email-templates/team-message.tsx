import * as React from 'npm:react@18.3.1'
import type { TemplateEntry } from './registry.ts'
import { NoticeEmail } from './layout.tsx'

// The message itself stays inside the app; the email only says there is one.
const Email = () => (
  <NoticeEmail
    preview="The FrustFreeOps team sent you a message"
    heading="New message from the FrustFreeOps team"
    lines={['The FrustFreeOps team sent you a private message.', 'Open Messages to read and reply.']}
    buttonLabel="Open Messages"
    path="/messages"
  />
)

export const template = {
  component: Email,
  subject: 'New message from the FrustFreeOps team',
  displayName: 'Message from the team',
  previewData: {},
} satisfies TemplateEntry
