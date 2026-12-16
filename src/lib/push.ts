import { supabase } from "@/integrations/supabase/client";

/** The notification worker lives in its own narrow scope so it never controls app pages. */
export const PUSH_WORKER = "/push-sw.js";
export const PUSH_SCOPE = "/push/";

export type PushSupport = "ok" | "unsupported" | "embedded" | "needs-install";

/** Whether this device can receive pushes, and if not, why (so the screen can say what to do). */
export const pushSupportFor = (env: { hasApis: boolean; embedded: boolean; ios: boolean; standalone: boolean }): PushSupport => {
  if (env.embedded) return "embedded";
  if (env.ios && !env.standalone) return "needs-install"; // iPhone/iPad allow pushes only from the Home Screen app
  return env.hasApis ? "ok" : "unsupported";
};

export const pushSupport = (): PushSupport => {
  const nav = navigator as Navigator & { standalone?: boolean };
  let embedded = false;
  try { embedded = window.self !== window.top; } catch { embedded = true; }
  return pushSupportFor({
    hasApis: "serviceWorker" in navigator && "PushManager" in window && "Notification" in window,
    embedded,
    ios: /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
    standalone: nav.standalone === true || window.matchMedia?.("(display-mode: standalone)").matches === true,
  });
};

/** The public key arrives as URL-safe base64; browsers want the raw bytes. */
export const keyBytes = (key: string): Uint8Array => {
  const b64 = key.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
};
const toKey = (buf: ArrayBuffer | null) => buf ? btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : "";

const registration = () => navigator.serviceWorker.getRegistration(PUSH_SCOPE);
const activated = (reg: ServiceWorkerRegistration) => new Promise<void>((resolve, reject) => {
  if (reg.active) return resolve();
  const worker = reg.installing ?? reg.waiting;
  if (!worker) return reject(new Error("Notifications could not start on this device."));
  worker.addEventListener("statechange", () => {
    if (worker.state === "activated") resolve();
    else if (worker.state === "redundant") reject(new Error("Notifications could not start on this device."));
  });
});

/** True when this device is subscribed and still allowed to show notifications. */
export async function pushEnabledHere(): Promise<boolean> {
  if (pushSupport() !== "ok" || Notification.permission !== "granted") return false;
  const sub = await (await registration())?.pushManager.getSubscription();
  if (!sub) return false;
  const { data: claims, error: claimError } = await supabase.auth.getClaims();
  const sessionId = claims?.claims?.session_id;
  if (claimError || typeof sessionId !== "string") return false;
  const { data, error } = await supabase.from("push_subscriptions").select("session_id").eq("endpoint", sub.endpoint).eq("session_id", sessionId).maybeSingle();
  if (error) throw new Error("Notification settings could not be loaded. Please try again.");
  return Boolean(data);
}

export async function enablePush(): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications are blocked for this site. Allow them in your browser's site settings, then try again.");
  const reg = await navigator.serviceWorker.register(PUSH_WORKER, { scope: PUSH_SCOPE });
  await activated(reg);
  const { data, error } = await supabase.functions.invoke("send-push", { method: "GET" });
  const publicKey = (data as { publicKey?: string } | null)?.publicKey;
  if (error || !publicKey) throw new Error("Notifications could not be set up. Please try again.");
  let sub = await reg.pushManager.getSubscription();
  if (sub && toKey(sub.options.applicationServerKey) !== publicKey) { await sub.unsubscribe(); sub = null; }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) as BufferSource });
  const { error: saveError } = await supabase.rpc("save_push_subscription", {
    _endpoint: sub.endpoint, _p256dh: toKey(sub.getKey("p256dh")), _auth: toKey(sub.getKey("auth")), _user_agent: navigator.userAgent,
  });
  if (saveError) { await sub.unsubscribe(); throw new Error(saveError.message); }
}

/** Stops pushes to this device; also called on sign-out so the next person here does not get this account's alerts. */
export async function disablePush(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  const sub = await (await registration())?.pushManager.getSubscription();
  if (!sub) return;
  await supabase.rpc("remove_push_subscription", { _endpoint: sub.endpoint });
  await sub.unsubscribe();
}

export async function sendTestPush(): Promise<number> {
  const { data, error } = await supabase.functions.invoke("send-push", { body: { test: true } });
  if (error) throw new Error("The test notification could not be sent.");
  return (data as { sent?: number } | null)?.sent ?? 0;
}
