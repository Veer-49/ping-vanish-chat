/**
 * Tests the service worker (public/push-sw.js) push + notificationclick
 * handlers in a simulated ServiceWorkerGlobalScope. Covers Android background
 * delivery (no clients open) and iOS/Android foreground (client focused).
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";

type Listener = (event: any) => void;

function loadSw() {
  const src = fs.readFileSync(path.resolve(__dirname, "../../../public/push-sw.js"), "utf8");

  const listeners: Record<string, Listener[]> = {};
  const showNotification = vi.fn().mockResolvedValue(undefined);
  const openWindow = vi.fn().mockResolvedValue({ focus: vi.fn() });
  const matchAll = vi.fn();

  const selfMock: any = {
    addEventListener: (type: string, cb: Listener) => {
      (listeners[type] ||= []).push(cb);
    },
    registration: { showNotification },
    clients: { matchAll, openWindow },
  };

  new Function("self", "clients", src)(selfMock, selfMock.clients);

  const fire = (type: string, event: any) =>
    Promise.all((listeners[type] || []).map((cb) => cb(event)));

  return { fire, showNotification, openWindow, matchAll };
}

function pushEvent(payload: object) {
  const waited: Promise<unknown>[] = [];
  return {
    data: { json: () => payload, text: () => JSON.stringify(payload) },
    waitUntil: (p: Promise<unknown>) => waited.push(p),
    _waited: waited,
  };
}

describe("push-sw: push event", () => {
  let sw: ReturnType<typeof loadSw>;
  beforeEach(() => {
    sw = loadSw();
  });

  it("shows a notification with title/body/tag from payload (Android background)", async () => {
    const ev = pushEvent({
      title: "Alice",
      body: "hey",
      tag: "conv-1",
      data: { conversation_id: "c-1", url: "/" },
    });
    await sw.fire("push", ev);
    await Promise.all(ev._waited);
    expect(sw.showNotification).toHaveBeenCalledTimes(1);
    const [title, opts] = sw.showNotification.mock.calls[0];
    expect(title).toBe("Alice");
    expect(opts.body).toBe("hey");
    expect(opts.tag).toBe("conv-1");
    expect(opts.renotify).toBe(true);
    expect(opts.data).toEqual({ conversation_id: "c-1", url: "/", sound: "/notification.mp3" });
  });

  it("falls back to 'Ping Me' title for malformed payloads (iOS edge case)", async () => {
    const ev = {
      data: {
        json: () => {
          throw new Error("bad json");
        },
        text: () => "raw",
      },
      waitUntil: vi.fn(),
    };
    await sw.fire("push", ev);
    expect(sw.showNotification).toHaveBeenCalledWith(
      "Ping Me",
      expect.objectContaining({ body: "raw" }),
    );
  });
});

describe("push-sw: notificationclick", () => {
  it("focuses an existing window when one is open (foreground)", async () => {
    const sw = loadSw();
    const focus = vi.fn();
    const navigate = vi.fn().mockResolvedValue(undefined);
    sw.matchAll.mockResolvedValue([{ focus, navigate, url: "/" }]);

    const ev = {
      notification: { close: vi.fn(), data: { url: "/chat/c-1" } },
      waitUntil: (p: Promise<unknown>) => p,
    };
    await sw.fire("notificationclick", ev);
    await new Promise((r) => setTimeout(r, 0));
    expect(ev.notification.close).toHaveBeenCalled();
    expect(focus).toHaveBeenCalled();
  });

  it("opens a new window when no client is available (background)", async () => {
    const sw = loadSw();
    sw.matchAll.mockResolvedValue([]);
    const ev = {
      notification: { close: vi.fn(), data: { url: "/chat/c-2" } },
      waitUntil: (p: Promise<unknown>) => p,
    };
    await sw.fire("notificationclick", ev);
    await new Promise((r) => setTimeout(r, 0));
    expect(sw.openWindow).toHaveBeenCalledWith("/chat/c-2");
  });
});
