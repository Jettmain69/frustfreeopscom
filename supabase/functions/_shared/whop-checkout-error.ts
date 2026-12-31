export const PAYMENTS_UNAVAILABLE = 'Payments are temporarily unavailable because our payment provider refused the request. You have not been charged. Please try again later or contact support.'

/** Whop's refusal of a new checkout: a log line holding only its error type and message, never the full body, and what the client may see. */
export function checkoutFailure(status: number, body: string, fallback: string): { log: string; message: string } {
  let detail = 'no reason given'
  try {
    const error = JSON.parse(body)?.error
    const parts = [error?.type, error?.message].filter((part): part is string => typeof part === 'string' && part !== '')
    if (parts.length) detail = parts.join(': ').slice(0, 300)
  } catch { /* Not JSON: an unrecognised body is never logged. */ }
  // 401 and 403 mean the platform's own key is refused, so retrying or editing the task cannot help the client.
  const denied = status === 401 || status === 403
  return {
    log: `Whop checkout [${status}] ${detail}${denied ? ' (WHOP_API_KEY needs checkout_configuration:create, plan:create, access_pass:create and access_pass:update)' : ''}`,
    message: denied ? PAYMENTS_UNAVAILABLE : fallback,
  }
}
