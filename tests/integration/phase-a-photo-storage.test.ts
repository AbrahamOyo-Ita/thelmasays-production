import { describe, expect, it } from "vitest";
import { FakeJobPhotoStorage } from "@/domain/ops/photo-storage";

describe("private job evidence storage contract", () => {
  it("stores bytes by opaque key and removes a failed database write", async () => {
    const provider = new FakeJobPhotoStorage();
    const key = "booking-id/opaque-photo-id";
    const bytes = new Uint8Array([0xff, 0xd8, 0xff]);
    await provider.upload(key, bytes, "image/jpeg");
    expect(provider.files.get(key)).toEqual({ bytes, contentType: "image/jpeg" });
    await provider.remove(key);
    expect(provider.files.has(key)).toBe(false);
  });
});
