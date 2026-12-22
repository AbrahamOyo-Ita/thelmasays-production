import { describe, expect, it } from "vitest";
import { guestStatusPath, hashGuestToken, newGuestToken } from "@/lib/guest-token";

describe("guest status tokens (FND-ID-02)", () => {
  it("issues 256-bit url-safe tokens and stores only a hash", () => {
    const { token, hash } = newGuestToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hash).toHaveLength(32);
    expect(hashGuestToken(token)!.equals(hash)).toBe(true);
  });

  it("a tampered token gives a different hash", () => {
    const { token, hash } = newGuestToken();
    const flipped = (token[0] === "A" ? "B" : "A") + token.slice(1);
    expect(hashGuestToken(flipped)!.equals(hash)).toBe(false);
  });

  it("rejects malformed tokens before any lookup", () => {
    for (const bad of [undefined, "", "demo", "a".repeat(42), "a".repeat(44), "a".repeat(42) + "="]) {
      expect(hashGuestToken(bad)).toBeNull();
    }
  });

  it("never repeats across 10k tokens", () => {
    const seen = new Set(Array.from({ length: 10_000 }, () => newGuestToken().token));
    expect(seen.size).toBe(10_000);
  });

  it("builds the short status path", () => {
    expect(guestStatusPath("CC-7K3Q9", "abc")).toBe("/r/CC-7K3Q9?t=abc");
  });
});
