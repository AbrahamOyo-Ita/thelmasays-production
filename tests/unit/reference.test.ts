import { describe, expect, it } from "vitest";
import { makeReference, REF_ALPHABET } from "@/lib/reference";

describe("makeReference", () => {
  it("has the prefix and only safe characters", () => {
    for (let i = 0; i < 1000; i++) {
      const ref = makeReference("CC");
      expect(ref).toMatch(new RegExp(`^CC-[${REF_ALPHABET}]{5}$`));
    }
  });
  it("never contains ambiguous characters", () => {
    expect(REF_ALPHABET).not.toMatch(/[01OILU]/);
  });
  it("is mostly unique over 10k draws (DB enforces true uniqueness)", () => {
    const set = new Set(Array.from({ length: 10_000 }, () => makeReference("CC", 7)));
    expect(set.size).toBeGreaterThan(9_990);
  });
});
