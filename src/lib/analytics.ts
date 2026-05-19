// Google Analytics 4 + conversion tracking
// 1. Replace GA_MEASUREMENT_ID with your real GA4 ID (Admin → Data Streams).
// 2. In GA4 Admin → Events, mark `book_call_click`, `book_call_scheduled`,
//    and `contact_form_submit` as Key Events (conversions).
// 3. Link GA4 ↔ Search Console in Admin → Product Links to see which
//    organic queries drive these conversions.
export const GA_MEASUREMENT_ID = "G-XXXXXXXXXX"; // <-- replace me

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag: (...args: unknown[]) => void;
  }
}

const isEnabled = () =>
  typeof window !== "undefined" &&
  GA_MEASUREMENT_ID &&
  GA_MEASUREMENT_ID !== "G-XXXXXXXXXX";

export const initGA = () => {
  if (!isEnabled()) return;
  if (document.getElementById("ga4-script")) return;

  const s = document.createElement("script");
  s.id = "ga4-script";
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
  document.head.appendChild(s);

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag(...args: unknown[]) {
    window.dataLayer.push(args);
  };
  window.gtag("js", new Date());
  window.gtag("config", GA_MEASUREMENT_ID, { send_page_view: true });

  // Calendly conversion: fires when a visitor completes booking
  window.addEventListener("message", (e: MessageEvent) => {
    if (
      typeof e.data === "object" &&
      e.data?.event === "calendly.event_scheduled"
    ) {
      trackEvent("book_call_scheduled", { source: "calendly" });
    }
  });
};

export const trackEvent = (
  name: string,
  params: Record<string, unknown> = {},
) => {
  if (!isEnabled()) return;
  window.gtag?.("event", name, params);
};

export const trackBookingClick = (location: string, label?: string) =>
  trackEvent("book_call_click", { location, label });
