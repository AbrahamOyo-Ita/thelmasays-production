import { describe, expect, it } from "vitest";
import { deployEnv } from "@/lib/deploy-env";
import { clientAddress } from "@/lib/rate-limit";

describe("hosting: Vercel or Netlify", () => {
  it("names the deployment the same way on both hosts", () => {
    expect(deployEnv({ NETLIFY: "true", CONTEXT: "production" })).toBe("production");
    expect(deployEnv({ NETLIFY: "true", CONTEXT: "deploy-preview" })).toBe("preview");
    expect(deployEnv({ VERCEL_ENV: "production" })).toBe("production");
    expect(deployEnv({ VERCEL_ENV: "preview" })).toBe("preview");
    expect(deployEnv({})).toBe("development");
  });

  it("rate limits count the visitor's own address on Netlify", () => {
    expect(clientAddress(new Headers({ "x-nf-client-connection-ip": "102.89.1.2", "x-forwarded-for": "10.0.0.1, 102.89.1.2" }))).toBe("102.89.1.2");
    expect(clientAddress(new Headers({ "x-real-ip": "41.58.0.9" }))).toBe("41.58.0.9");
    expect(clientAddress(new Headers({ "x-forwarded-for": "105.112.3.4, 10.0.0.1" }))).toBe("105.112.3.4");
  });
});
