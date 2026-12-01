/** Seconds to wait before another auth email can be requested, read from the sign-in service's rate-limit message; null when the message is not about waiting. */
export const retryAfterSeconds = (message: string | null | undefined): number | null => {
  if (!message) return null;
  const match = message.match(/after\s+(\d+)\s+second/i);
  if (match) return Math.max(1, Number(match[1]));
  return /rate limit|too many/i.test(message) ? 60 : null;
};
