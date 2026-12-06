import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

/** Tapping a push while the app is already open asks this tab to go to the notification's page. */
export function usePushOpen() {
  const navigate = useNavigate();
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== "push-open" || typeof event.data.url !== "string") return;
      const target = new URL(event.data.url, window.location.origin);
      if (target.origin === window.location.origin) navigate(target.pathname + target.search + target.hash);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [navigate]);
}
