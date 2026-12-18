import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { pushState, encodeCursor, decodeCursor } = await import("@/domain/ntf/inbox");
const { pushMessage, digestText } = await import("@/domain/ntf/worker");
const { parseDsn } = await import("@/lib/alert");
const { cronAuthorised } = await import("@/lib/cron-auth");
const { deviceLabel, pushSubscriptionSchema } = await import("@/lib/push-subscription");
const { pushConfigured } = await import("@/lib/push");

const base = {
  notification_id: "0193f2aa-0000-7000-8000-000000000001", endpoint: "https://fcm.googleapis.com/x", p256dh: "p", auth_secret: "a",
  title: "New enquiry. Coaching.", body: "Tap to review CO-4M8PZ.", tag: "enquiry:abc", priority: "high", summary: false, expires_at: null,
};

describe("delivery state words (NTF-009)", () => {
  it("never claims an alert was seen, only sent", () => {
    expect(pushState("send", ["accepted"])).toBe("sent");
    expect(pushState("send", ["queued"])).toBe("sending");
    expect(pushState("send", ["dead"])).toBe("failed");
    expect(pushState("send", [])).toBe("no_device");
    expect(pushState("held", ["held"])).toBe("held");
    expect(pushState("held", ["digested"])).toBe("digest");
    expect(pushState("none", [])).toBe("inbox");
    expect(pushState("collapsed", ["collapsed"])).toBe("collapsed");
    expect(pushState("summary", ["accepted"])).toBe("summary");
  });
});

describe("push payload (NTF-003, NTF-004)", () => {
  it("carries the rule text, a tag and an admin deep link that records the open", () => {
    const m = pushMessage(base);
    expect(m.payload).toEqual({ title: base.title, body: base.body, tag: "enquiry:abc", url: `/admin/inbox/${base.notification_id}` });
    expect(m.urgency).toBe("high");
    expect(m.ttlSeconds).toBe(86_400);
  });
  it("summaries say nothing specific and collapse by kind", () => {
    expect(pushMessage({ ...base, summary: true }).payload).toEqual({ title: "Several new updates", body: "Open your inbox to see them.", tag: "enquiry:summary", url: "/admin/inbox" });
  });
  it("time-bound alerts expire at the push service too (NTF-008)", () => {
    const now = Date.parse("2026-12-18T12:00:00Z");
    expect(pushMessage({ ...base, priority: "normal", expires_at: new Date(now + 600_000) }, now)).toMatchObject({ ttlSeconds: 600, urgency: "normal" });
    expect(pushMessage({ ...base, expires_at: new Date(now - 1000) }, now).ttlSeconds).toBe(60);
  });
});

describe("digest text (NTF-006)", () => {
  it("groups by business", () => {
    const t = digestText([
      { unit_name: "Coaching", title: "New enquiry. Coaching.", deep_link: "/admin" },
      { unit_name: "Crystal Clean", title: "Payment received. Crystal Clean.", deep_link: "/admin" },
      { unit_name: "Coaching", title: "Payment received. Coaching.", deep_link: "/admin" },
    ], "https://x.test");
    expect(t).toContain("Coaching\n- New enquiry. Coaching.\n- Payment received. Coaching.\n\nCrystal Clean\n- Payment received. Crystal Clean.");
    expect(t).toContain("https://x.test/admin/inbox");
  });
});

describe("inbox cursor", () => {
  it("round-trips and rejects junk", () => {
    const at = new Date("2026-12-18T10:00:00.123Z");
    const c = encodeCursor(at, base.notification_id);
    expect(decodeCursor(c)).toEqual({ at: at.toISOString(), id: base.notification_id });
    expect(decodeCursor("not-a-cursor")).toBeNull();
    expect(decodeCursor(Buffer.from("2026|'; drop table").toString("base64url"))).toBeNull();
    expect(decodeCursor(undefined)).toBeNull();
  });
});

describe("tech alerts (NTF-012)", () => {
  it("parses a Sentry DSN into the store endpoint", () => {
    expect(parseDsn("https://abc123@o1.ingest.sentry.io/4507")).toEqual({ url: "https://o1.ingest.sentry.io/api/4507/store/", key: "abc123" });
    expect(parseDsn("http://abc@host/1")).toBeNull();
    expect(parseDsn("nonsense")).toBeNull();
    expect(parseDsn(undefined)).toBeNull();
  });
});

describe("cron secret", () => {
  const req = (h?: string) => new Request("https://x.test/api/cron/notifications", { headers: h ? { authorization: h } : {} });
  it("accepts only the exact bearer secret", () => {
    expect(cronAuthorised(req("Bearer s3cret"), "s3cret")).toBe(true);
    expect(cronAuthorised(req("Bearer wrong!"), "s3cret")).toBe(false);
    expect(cronAuthorised(req(), "s3cret")).toBe(false);
    expect(cronAuthorised(req("Bearer "), undefined)).toBe(false);
  });
});

describe("devices", () => {
  it("labels without identifying the person", () => {
    expect(deviceLabel("Mozilla/5.0 (Linux; Android 14) AppleWebKit Chrome/131 Mobile Safari/537.36")).toBe("Android, Chrome");
    expect(deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit Version/18.0 Mobile Safari/604.1")).toBe("iPhone, Safari");
    expect(deviceLabel(null)).toBe("Device, browser");
  });
  it("accepts only real push services", () => {
    const keys = { p256dh: "B".repeat(87), auth: "a".repeat(22) };
    expect(pushSubscriptionSchema.safeParse({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys }).success).toBe(true);
    expect(pushSubscriptionSchema.safeParse({ endpoint: "https://evil.example/fcm.googleapis.com", keys }).success).toBe(false);
    expect(pushSubscriptionSchema.safeParse({ endpoint: "http://fcm.googleapis.com/x", keys }).success).toBe(false);
  });
  it("push needs both VAPID keys", () => {
    expect(pushConfigured({ NEXT_PUBLIC_VAPID_PUBLIC_KEY: "x" })).toBe(false);
    expect(pushConfigured({ NEXT_PUBLIC_VAPID_PUBLIC_KEY: "x", VAPID_PRIVATE_KEY: "y" })).toBe(true);
  });
});
