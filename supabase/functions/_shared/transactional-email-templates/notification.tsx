import * as React from 'npm:react@18.3.1'
import type { TemplateEntry } from './registry.ts'
import { NoticeEmail, oneLine } from './layout.tsx'

interface Props { title?: string; message?: string; path?: string }

const Email = ({ title, message, path }: Props) => (
  <NoticeEmail
    preview={title ? `Update: ${oneLine(title)}` : 'You have a new notification'}
    heading={title ? oneLine(title, 200) : 'You have a new notification'}
    lines={[message || 'Something changed on your account. Open FrustFreeOps to see the details.']}
    buttonLabel="Open FrustFreeOps"
    path={path}
  />
)

export const template = {
  component: Email,
  subject: (d: Record<string, any>) => (d.title ? `Update: ${oneLine(d.title, 80)}` : 'You have a new notification on FrustFreeOps'),
  displayName: 'Task and project notification',
  previewData: { title: 'Logo redesign for a bakery', message: 'A professional is interested. Accept or decline them from your dashboard.', path: '/dashboard' },
} satisfies TemplateEntry
