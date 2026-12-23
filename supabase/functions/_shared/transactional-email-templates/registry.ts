import type { ComponentType } from 'npm:react@18.3.1'

export interface TemplateEntry {
  component: ComponentType<any>
  subject: string | ((data: Record<string, any>) => string)
  displayName?: string
  previewData?: Record<string, any>
  /** Fixed recipient — overrides caller-provided recipientEmail when set. */
  to?: string
}

import { template as chatMessage } from './chat-message.tsx'
import { template as notification } from './notification.tsx'
import { template as supportReply } from './support-reply.tsx'
import { template as teamMessage } from './team-message.tsx'
import { template as foundingWelcome } from './founding-welcome.tsx'
import { template as verificationCode } from './verification-code.tsx'

/** Template registry: maps template names to their React Email components. */
export const TEMPLATES: Record<string, TemplateEntry> = {
  'chat-message': chatMessage,
  'notification': notification,
  'team-message': teamMessage,
  'support-reply': supportReply,
  'founding-welcome': foundingWelcome,
  'verification-code': verificationCode,
}
