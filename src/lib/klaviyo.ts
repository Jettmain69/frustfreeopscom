// Klaviyo onsite helpers
declare global {
  interface Window {
    klaviyo?: any;
    _klOnsite?: any[];
  }
}

export type KlaviyoSource =
  | "homepage_lead_magnet"
  | "about_page_signup"
  | "footer_signup"
  | "exit_intent_popup";

export interface SubscribePayload {
  email: string;
  firstName?: string;
  source: KlaviyoSource;
}

export async function klaviyoSubscribe({ email, firstName, source }: SubscribePayload) {
  if (typeof window === "undefined") return;
  const kl = window.klaviyo;
  if (!kl) return;

  const profile: Record<string, any> = {
    $email: email,
    $source: source,
    lead_source: source,
    signup_source: source,
  };
  if (firstName) profile.$first_name = firstName;

  try {
    await kl.push(["identify", profile]);
    await kl.push([
      "track",
      "Subscribed to List",
      { source, list: source, email, first_name: firstName ?? null },
    ]);
  } catch (e) {
    // swallow – non-blocking
    console.warn("Klaviyo push failed", e);
  }
}
