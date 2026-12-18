import { afterAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { submitCleaningRequest } from "@/app/(public)/actions";
import { SERVICE_AREAS, PROPERTY_TYPES } from "@/domain/ops/cleaning-request";
import { getGuestEnquiryStatus } from "@/domain/crm/guest-status";
import { adminDb, closeAdmin } from "./helpers";

afterAll(closeAdmin);

function request(overrides: Record<string, unknown> = {}) {
  const date = new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10);
  return {
    service: "deep",
    propertyType: PROPERTY_TYPES[0],
    rooms: 3,
    preferredDate: date,
    timeWindow: "morning",
    area: SERVICE_AREAS[0],
    address: "12 Admiralty Way",
    landmark: "Near the bank",
    accessNotes: "",
    name: "Ada Test",
    phone: "0803 123 4567",
    email: "ada@example.test",
    consent: true,
    idempotencyKey: randomUUID(),
    ...overrides,
  };
}

describe("Crystal Clean intake (CLN-001/002)", () => {
  it("stores a real enquiry with a CC reference, not demo", async () => {
    const r = await submitCleaningRequest(request());
    expect(r).toMatchObject({ ok: true, demo: false, replay: false });
    if (!r.ok) return;
    expect(r.reference).toMatch(/^CC-[0-9A-Z]{5}$/);
    const { rows } = await adminDb().query("select service_key, source::text from crm.enquiries where reference = $1", [r.reference]);
    expect(rows[0]).toEqual({ service_key: "deep", source: "web_form" });
  });

  it("a double tap with the same key returns the same reference", async () => {
    const input = request();
    const [a, b] = await Promise.all([submitCleaningRequest(input), submitCleaningRequest(input)]);
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(a.reference).toBe(b.reference);
    expect([a.replay, b.replay].sort()).toEqual([false, true]);
  });

  it("re-validates on the server", async () => {
    const r = await submitCleaningRequest(request({ consent: false, phone: "123" }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.fields).sort()).toEqual(["consent", "phone"]);
  });

  it("FND-ID-02: the confirmation link opens the status; the reference alone or another token does not", async () => {
    const a = await submitCleaningRequest(request());
    const b = await submitCleaningRequest(request());
    if (!a.ok || !b.ok) throw new Error("intake failed");
    const tokenOf = (p: string) => new URL(p, "https://x.test").searchParams.get("t")!;
    expect(a.statusPath).toMatch(/^\/r\/CC-[0-9A-Z]{5}\?t=[\w-]{43}$/);
    const status = await getGuestEnquiryStatus(a.reference, tokenOf(a.statusPath));
    expect(status).toMatchObject({ reference: a.reference, status: "new", serviceKey: "deep", unitName: "Crystal Clean" });
    expect(JSON.stringify(status)).not.toMatch(/Ada|0803|Admiralty|ada@/);
    expect(await getGuestEnquiryStatus(a.reference, undefined)).toBeNull();
    expect(await getGuestEnquiryStatus(a.reference, tokenOf(b.statusPath))).toBeNull();
    await adminDb().query("update core.guest_tokens set revoked_at = now() where token_hash = sha256($1::text::bytea)", [tokenOf(a.statusPath)]);
    expect(await getGuestEnquiryStatus(a.reference, tokenOf(a.statusPath))).toBeNull();
  });
});
