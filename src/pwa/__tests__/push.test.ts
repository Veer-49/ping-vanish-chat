import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";

const { upsertMock, deleteEqMock, getUserMock } = vi.hoisted(() => ({
  upsertMock: vi.fn().mockResolvedValue({ error: null }),
  deleteEqMock: vi.fn().mockResolvedValue({ error: null }),
  getUserMock: vi.fn().mockResolvedValue({ data: { user: { id: "user-123" } } }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: vi.fn(() => ({
      upsert: upsertMock,
      delete: vi.fn(() => ({ eq: deleteEqMock })),
    })),
    auth: { getUser: getUserMock },
  },
}));

import { subscribePush, unsubscribePush, getPushStatus } from "@/pwa/push";

type Platform = "android" | "ios" | "unsupported";

function buildSubscription(endpoint = "https://push.example/abc") {
  return {
    endpoint,
    toJSON: () => ({ endpoint, keys: { p256dh: "p256dh-key", auth: "auth-key" } }),
    getKey: (name: string) => new TextEncoder().encode(name === "p256dh" ? "p" : "a").buffer,
    unsubscribe: vi.fn().mockResolvedValue(true),
  };
}

function setupEnv(platform: Platform, opts: { permission?: NotificationPermission; existingSub?: ReturnType<typeof buildSubscription> | null } = {}) {
  const permission: NotificationPermission = opts.permission ?? "granted";
  const ua =
    platform === "android"
      ? "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36"
      : platform === "ios"
      ? "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1"
      : "node";

  Object.defineProperty(window, "navigator", {
    configurable: true,
    value: {
      userAgent: ua,
      ...(platform !== "unsupported" && {
        serviceWorker: {
          getRegistration: vi.fn().mockResolvedValue({
            pushManager: {
              getSubscription: vi.fn().mockResolvedValue(opts.existingSub ?? null),
              subscribe: vi.fn().mockResolvedValue(buildSubscription()),
            },
          }),
          register: vi.fn(),
        },
      }),
    },
  });

  if (platform === "unsupported") {
    delete (window as any).PushManager;
    delete (window as any).Notification;
  } else {
    (window as any).PushManager = class {};
    (window as any).Notification = class {
      static permission: NotificationPermission = permission;
      static requestPermission = vi.fn().mockResolvedValue(permission);
    };
  }
}

describe("subscribePush (web push for mobile PWAs)", () => {
  beforeEach(() => {
    upsertMock.mockClear();
    deleteEqMock.mockClear();
    getUserMock.mockClear();
  });
  afterEach(() => vi.restoreAllMocks());

  it("Android Chrome: subscribes and persists endpoint+keys with UA", async () => {
    setupEnv("android");
    const ok = await subscribePush();
    expect(ok).toBe(true);
    expect(upsertMock).toHaveBeenCalledTimes(1);
    const [row, conflict] = upsertMock.mock.calls[0];
    expect(row.user_id).toBe("user-123");
    expect(row.endpoint).toMatch(/^https:\/\/push\.example\//);
    expect(row.p256dh).toBe("p256dh-key");
    expect(row.auth).toBe("auth-key");
    expect(row.user_agent).toMatch(/Android/);
    expect(conflict).toEqual({ onConflict: "endpoint" });
  });

  it("iOS Safari (installed PWA): subscribes successfully when permission granted", async () => {
    setupEnv("ios");
    const ok = await subscribePush();
    expect(ok).toBe(true);
    expect(upsertMock.mock.calls[0][0].user_agent).toMatch(/iPhone/);
  });

  it("returns false when Notification permission is denied", async () => {
    setupEnv("android", { permission: "denied" });
    expect(await subscribePush()).toBe(false);
    expect(upsertMock).not.toHaveBeenCalled();
  });

  it("does not auto-prompt when requestPermission flag is unset", async () => {
    setupEnv("android", { permission: "default" });
    expect(await subscribePush()).toBe(false);
    expect(upsertMock).not.toHaveBeenCalled();
  });

  it("reuses existing subscription instead of re-subscribing", async () => {
    const existing = buildSubscription("https://push.example/existing");
    setupEnv("android", { existingSub: existing });
    expect(await subscribePush()).toBe(true);
    expect(upsertMock.mock.calls[0][0].endpoint).toBe("https://push.example/existing");
  });

  it("reports unsupported on browsers without PushManager (e.g. iOS Safari < 16.4)", async () => {
    setupEnv("unsupported");
    expect(await subscribePush()).toBe(false);
    expect(await getPushStatus()).toBe("unsupported");
  });
});

describe("unsubscribePush", () => {
  beforeEach(() => {
    upsertMock.mockClear();
    deleteEqMock.mockClear();
  });

  it("deletes the subscription row and calls unsubscribe()", async () => {
    const sub = buildSubscription("https://push.example/del");
    setupEnv("android", { existingSub: sub });
    expect(await unsubscribePush()).toBe(true);
    expect(deleteEqMock).toHaveBeenCalled();
    expect(sub.unsubscribe).toHaveBeenCalled();
  });

  it("returns true (noop) when no subscription exists", async () => {
    setupEnv("android", { existingSub: null });
    expect(await unsubscribePush()).toBe(true);
    expect(deleteEqMock).not.toHaveBeenCalled();
  });
});

describe("getPushStatus", () => {
  it("reports enabled when subscription is present", async () => {
    setupEnv("android", { existingSub: buildSubscription() });
    expect(await getPushStatus()).toBe("enabled");
  });
  it("reports disabled when no subscription yet", async () => {
    setupEnv("android", { existingSub: null });
    expect(await getPushStatus()).toBe("disabled");
  });
  it("reports denied when notifications are blocked", async () => {
    setupEnv("ios", { permission: "denied" });
    expect(await getPushStatus()).toBe("denied");
  });
});
