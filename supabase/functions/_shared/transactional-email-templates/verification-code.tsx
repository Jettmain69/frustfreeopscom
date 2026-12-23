import * as React from 'npm:react@18.3.1'
import type { TemplateEntry } from './registry.ts'
import { NoticeEmail, oneLine } from './layout.tsx'

interface Props { code?: string; minutes?: string; action?: string }

const Email = ({ code, minutes, action }: Props) => (
  <NoticeEmail
    preview="Your FrustFreeOps verification code"
    heading="Your verification code"
    lines={[
      `Use this code to ${oneLine(action || 'confirm your request', 80)}: ${oneLine(code, 6)}`,
      `It expires in ${oneLine(minutes || '10', 3)} minutes and can be used once.`,
      'If you did not ask for this, do not share the code. Change your password and contact Customer Support.',
    ]}
    buttonLabel="Open Settings"
    path="/settings?section=account"
  />
)

export const template = {
  component: Email,
  subject: 'Your FrustFreeOps verification code',
  displayName: 'Verification code',
  previewData: { code: '123456', minutes: '10', action: 'confirm your account deletion request' },
} satisfies TemplateEntry
