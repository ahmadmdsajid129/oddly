/**
 * @file push.ts
 * @package @oddly/web
 *
 * Web Push and Service Worker registration client helpers (P10.01, P10.02).
 */

export function isPushSupported(): boolean {
  if (typeof window === "undefined") return false;
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function getNotificationPermission(): NotificationPermission {
  if (typeof window === "undefined" || !("Notification" in window)) return "default";
  return Notification.permission;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Registers service worker at /sw.js
 */
export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!isPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    return reg;
  } catch (err) {
    console.warn("[SW] Registration failed:", err);
    return null;
  }
}

/**
 * Requests notification permission and subscribes to Web Push.
 */
export async function subscribeUserToPush(
  vapidKey?: string
): Promise<{ success: boolean; subscription?: PushSubscription; error?: string }> {
  if (!isPushSupported()) {
    return { success: false, error: "Push notifications are not supported by this browser." };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return { success: false, error: "Notification permission was denied." };
    }

    const key = vapidKey ?? (await (await fetch("/v1/push/key", { cache: "no-store" })).json()).key;
    if (!key) throw Error("Push unavailable");
    const subscription = await browserSubscription(key);
    const synced = await fetch("/v1/inbox", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...subscription.toJSON(), action: "enable" }),
    });
    if (!synced.ok) throw Error("Sign in before enabling alerts.");
    try {
      localStorage.setItem("oddly_push_subscribed", "true");
    } catch {}
    return { success: true, subscription };
  } catch (err: any) {
    console.error("[Push] Subscription error:", err);
    return { success: false, error: err?.message || "Failed to subscribe to push notifications" };
  }
}

/**
 * Checks if user is eligible for second-visit push permission prompt (P10.02).
 */
export function shouldShowPushPrompt(): boolean {
  if (typeof window === "undefined" || !isPushSupported()) return false;
  if (Notification.permission !== "default") return false;

  try {
    const dismissed = localStorage.getItem("oddly_push_prompt_dismissed");
    if (dismissed === "true") return false;

    // Check visit count
    const visitCount = parseInt(localStorage.getItem("oddly_visit_count") || "1", 10);
    return visitCount >= 2;
  } catch {
    return false;
  }
}

export function recordVisit(): void {
  if (typeof window === "undefined") return;
  try {
    const count = parseInt(localStorage.getItem("oddly_visit_count") || "0", 10);
    localStorage.setItem("oddly_visit_count", String(count + 1));
  } catch {
    // ignore
  }
}

export async function browserSubscription(key: string) {
  if (!isPushSupported() || (await Notification.requestPermission()) !== "granted")
    throw Error("Notifications unavailable");
  if (!(await registerServiceWorker())) throw Error("Worker unavailable");
  const reg = await navigator.serviceWorker.ready;
  const bytes = urlBase64ToUint8Array(key);
  const old = await reg.pushManager.getSubscription();
  if (
    old &&
    String(new Uint8Array(old.options.applicationServerKey ?? new ArrayBuffer(0))) === String(bytes)
  )
    return old;
  if (old) await old.unsubscribe();
  return reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: bytes as BufferSource,
  });
}
