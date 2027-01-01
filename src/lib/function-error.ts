import { professionalWording } from './member-wording';

/** The server's own reason for refusing a request, such as the payment lock; null when it gave none. */
export async function serverReason(error: unknown): Promise<string | null> {
  const response = (error as { context?: unknown } | null)?.context;
  if (!(response instanceof Response)) return null;
  const body = await response.json().catch(() => null);
  return typeof body?.error === 'string' ? professionalWording(body.error) : null;
}
