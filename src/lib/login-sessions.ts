export type LoginSession = {
  id: string;
  createdAt: string;
  lastActiveAt: string;
  userAgent: string;
  isCurrent: boolean;
};

/** Only accept the fields exposed by my_login_sessions; never render the raw user agent. */
export function parseLoginSessions(value: unknown): LoginSession[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap(item => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    if (typeof row.id !== "string" || typeof row.created_at !== "string" || typeof row.last_active_at !== "string") return [];
    return [{
      id: row.id,
      createdAt: row.created_at,
      lastActiveAt: row.last_active_at,
      userAgent: typeof row.user_agent === "string" ? row.user_agent : "",
      isCurrent: row.is_current === true,
    }];
  });
}

export function describeLoginDevice(userAgent: string): { name: string; mobile: boolean } {
  const ua = userAgent.trim();
  if (!ua) return { name: "Unknown device", mobile: false };
  const browser = /Edg\//.test(ua) ? "Edge"
    : /OPR\//.test(ua) ? "Opera"
    : /SamsungBrowser\//.test(ua) ? "Samsung Internet"
    : /Firefox\/|FxiOS\//.test(ua) ? "Firefox"
    : /Chrome\/|CriOS\//.test(ua) ? "Chrome"
    : /Safari\//.test(ua) ? "Safari"
    : "Unknown browser";
  const platform = /iPhone/.test(ua) ? "iPhone"
    : /iPad/.test(ua) ? "iPad"
    : /Android/.test(ua) ? "Android"
    : /Windows/.test(ua) ? "Windows"
    : /CrOS/.test(ua) ? "ChromeOS"
    : /Mac OS X|Macintosh/.test(ua) ? "Mac"
    : /Linux/.test(ua) ? "Linux"
    : "unknown platform";
  return {
    name: `${browser} on ${platform}`,
    mobile: /iPhone|iPad|iPod|Android|Mobile/.test(ua),
  };
}
