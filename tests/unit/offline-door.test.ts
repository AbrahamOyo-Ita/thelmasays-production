import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { admitLocally, applySync, emptyDoor, markUsed, mergeManifest, sha256Hex, type DoorEntry } from "@/lib/offline-door";

const entry = (n: number, status: DoorEntry["status"] = "valid"): DoorEntry => ({ ticketId: `t${n}`, tokenHash: `h${n}`, firstName: `P${n}`, ticketType: "Free entry", status, usedAt: null });

describe("offline door (D-043)", () => {
  it("admits once, then says already used, and queues the admission", () => {
    let s = mergeManifest(emptyDoor(), [entry(1), entry(2, "cancelled")], "2026-12-19T10:00:00Z");
    const first = admitLocally(s, "h1", new Date("2026-12-19T10:01:00Z"));
    expect(first.outcome).toMatchObject({ result: "admitted", firstName: "P1" });
    s = first.state;
    expect(s.queue).toEqual([{ ticketId: "t1", scannedAt: "2026-12-19T10:01:00.000Z" }]);
    expect(admitLocally(s, "h1", new Date()).outcome.result).toBe("already_used");
    expect(admitLocally(s, "h2", new Date()).outcome.result).toBe("not_valid");
    expect(admitLocally(s, "nope", new Date()).outcome.result).toBe("not_valid");
  });

  it("a refreshed list never undoes an admission waiting to sync, but brings other phones' admissions", () => {
    let s = mergeManifest(emptyDoor(), [entry(1), entry(2)], "a");
    s = admitLocally(s, "h1", new Date()).state;
    s = mergeManifest(s, [entry(1), { ...entry(2), status: "used", usedAt: "x" }], "b");
    expect(s.entries.h1!.status).toBe("used");
    expect(s.entries.h2!.status).toBe("used");
    expect(s.at).toBe("b");
  });

  it("sync drops settled scans and counts clashes", () => {
    let s = mergeManifest(emptyDoor(), [entry(1), entry(2)], "a");
    s = admitLocally(s, "h1", new Date()).state;
    s = admitLocally(s, "h2", new Date()).state;
    s = applySync(s, s.queue, [{ ticketId: "t1", result: "admitted" }, { ticketId: "t2", result: "already_used" }]);
    expect(s.queue).toEqual([]);
    expect(s.clashes).toBe(1);
  });

  it("remembers online admissions and hashes like the server", async () => {
    const s = markUsed(mergeManifest(emptyDoor(), [entry(1)], "a"), "h1", "now");
    expect(admitLocally(s, "h1", new Date()).outcome.result).toBe("already_used");
    expect(await sha256Hex("AAAAAAAAAAAAAAAAAAAAAA")).toBe(createHash("sha256").update("AAAAAAAAAAAAAAAAAAAAAA").digest("hex"));
  });
});
