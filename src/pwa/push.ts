import { supabase } from "@/integrations/supabase/client";

const VAPID_PUBLIC_KEY =
  "BEmnNdAdJiddk3GQL3d0WfZ-977I0feFBWpqN6K0Ftxj_RhUrX-xdwCcu2fDW2kEGuNUKpwIqanMaenkxS-Gogo";
const PUSH_SW_PATH = "/push-sw.js";
const PUSH_SCOPE = "/push/";
const VAPID_STORAGE_KEY = "ping-me:vapid-public-key";

function urlBase64ToUint8Array(base64String: string): BufferSource {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const buf = new ArrayBuffer(raw.length);
  const view = new Uint8Array(buf);
  for (let i = 0; i < raw.length; i++) view[i] = raw.charCodeAt(i);
  return view;
}

function bufToBase64(buf: ArrayBuffer | null): string {
  if (!buf) return "";
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

async function waitForActivation(reg: ServiceWorkerRegistration) {
  if (reg.active) return reg;
  const worker = reg.installing || reg.waiting;
  if (!worker) return reg;
  await new Promise<void>((resolve) => {
    if (worker.state === "activated") return resolve();
    worker.addEventListener("statechange", () => {
      if (worker.state === "activated") resolve();
    });
  });
  return reg;
}

async function getPushRegistration() {
  const existing = await navigator.serviceWorker.getRegistration(PUSH_SCOPE);
  if (existing) return existing;
  const reg = await navigator.serviceWorker.register(PUSH_SW_PATH, { scope: PUSH_SCOPE });
  return waitForActivation(reg);
}

function extractAppServerKey(subscription: PushSubscription): string {
  const json = subscription.toJSON() as PushSubscriptionJSON & {
    options?: { applicationServerKey?: string | null };
  };
  const key = json.options?.applicationServerKey;
  if (key) return key.replace(/=/g, "");
  return "";
}

function shouldReplaceSubscription(subscription: PushSubscription): boolean {
  const expectedKey = VAPID_PUBLIC_KEY.replace(/=/g, "");
  const currentKey = extractAppServerKey(subscription);
  if (currentKey && currentKey !== expectedKey) return true;
  try {
    const storedKey = window.localStorage.getItem(VAPID_STORAGE_KEY);
    const isAppleEndpoint = subscription.endpoint.includes("web.push.apple.com");
    return (!currentKey && isAppleEndpoint && storedKey !== expectedKey) || (!!storedKey && storedKey !== expectedKey);
  } catch {
    return false;
  }
}

async function ensureCurrentSubscription(reg: ServiceWorkerRegistration) {
  const existing = await reg.pushManager.getSubscription();
  if (existing) {
    if (!shouldReplaceSubscription(existing)) return existing;
    await deleteSubscription(existing.endpoint);
    await existing.unsubscribe();
  }

  return reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
  });
}

let soundListenerAttached = false;

export function attachPushSoundBridge() {
  if (typeof window === "undefined") return;
  if (soundListenerAttached) return;
  if (!("serviceWorker" in navigator)) return;
  soundListenerAttached = true;
  navigator.serviceWorker.addEventListener("message", (event) => {
    const data = event.data;
    if (!data || data.type !== "PLAY_NOTIFICATION_SOUND") return;
    try {
      const url = data.url || "/notification.mp3";
      const audio = new Audio(url);
      audio.preload = "auto";
      const p = audio.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {
          // Autoplay blocked or unsupported — OS notification sound is the fallback.
        });
      }
    } catch {
      // ignore — rely on OS notification sound
    }
  });
}

async function deleteSubscription(endpoint: string) {
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
}

export async function subscribePush(options: { requestPermission?: boolean } = {}): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return false;
  if (!("Notification" in window)) return false;
  if (Notification.permission === "default" && options.requestPermission) {
    await Notification.requestPermission();
  }
  if (Notification.permission !== "granted") return false;

  try {
    const reg = await getPushRegistration();
    const sub = await ensureCurrentSubscription(reg);

    const { data: userData } = await supabase.auth.getUser();
    const user = userData?.user;
    if (!user) return false;

    const json = sub.toJSON();
    const endpoint = json.endpoint!;
    const p256dh = json.keys?.p256dh || bufToBase64(sub.getKey("p256dh"));
    const auth = json.keys?.auth || bufToBase64(sub.getKey("auth"));

    const { error } = await supabase
      .from("push_subscriptions")
      .upsert(
        {
          user_id: user.id,
          endpoint,
          p256dh,
          auth,
          user_agent: navigator.userAgent,
        },
        { onConflict: "endpoint" },
      );
    if (error) {
      console.warn("save push sub failed", error);
      return false;
    }
    try {
      window.localStorage.setItem(VAPID_STORAGE_KEY, VAPID_PUBLIC_KEY.replace(/=/g, ""));
    } catch {
      // ignore storage failures; push still works for this session
    }
    return true;
  } catch (e) {
    console.warn("subscribePush failed", e);
    return false;
  }
}

export async function unsubscribePush(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return false;

  try {
    const reg = await navigator.serviceWorker.getRegistration(PUSH_SCOPE);
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return true;
    await deleteSubscription(sub.endpoint);
    await sub.unsubscribe();
    return true;
  } catch (e) {
    console.warn("unsubscribePush failed", e);
    return false;
  }
}

export async function getPushStatus(): Promise<"unsupported" | "denied" | "enabled" | "disabled"> {
  if (typeof window === "undefined") return "unsupported";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return "unsupported";
  }
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration(PUSH_SCOPE);
  const sub = await reg?.pushManager.getSubscription();
  return sub ? "enabled" : "disabled";
}