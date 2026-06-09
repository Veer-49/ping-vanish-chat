/* global self, clients */

const SOUND_URL = "/notification.mp3";

async function notifyClientsToPlaySound(soundUrl) {
  try {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (!wins.length) return false;
    let delivered = false;
    for (const w of wins) {
      try {
        w.postMessage({ type: "PLAY_NOTIFICATION_SOUND", url: soundUrl });
        delivered = true;
      } catch {
        // ignore
      }
    }
    return delivered;
  } catch {
    return false;
  }
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Ping Me", body: event.data ? event.data.text() : "" };
  }

  const title = data.title || "Ping Me";
  const soundUrl = data.sound || SOUND_URL;
  const options = {
    body: data.body || "",
    icon: data.icon || "/favicon.png",
    badge: data.badge || "/favicon.png",
    tag: data.tag,
    data: { ...(data.data || { url: "/" }), sound: soundUrl },
    renotify: true,
    silent: false,
    vibrate: [120, 60, 120],
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      notifyClientsToPlaySound(soundUrl),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url || "/";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if ("focus" in w) {
          w.navigate?.(target).catch(() => {});
          return w.focus();
        }
      }
      return clients.openWindow?.(target);
    }),
  );
});