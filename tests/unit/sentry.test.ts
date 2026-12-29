import type { ErrorEvent, Log } from "@sentry/nextjs";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { cleanAttributes, cleanEvent, cleanLog, cleanSpan } = await import("@/lib/sentry-privacy");
const { browserFrame } = await import("@/lib/alert");

// A made-up ticket token, the shape real ones have. Not a secret.
const TOKEN = "testtokentesttokentesttoken";

describe("Sentry privacy (D-076)", () => {
  it("removes the visitor, request, breadcrumbs, local variables and raw path from errors", () => {
    const event = cleanEvent({
      type: undefined,
      user: { ip_address: "102.89.1.1", email: "ada@example.com" },
      server_name: "adas-macbook",
      breadcrumbs: [{ message: "ada@example.com" }],
      request: { method: "POST", url: `https://x.test/t/${TOKEN}`, data: "phone=08031234567", cookies: { s: "1" }, headers: { cookie: "s=1" } },
      message: "Failed for ada@example.com",
      transaction: `GET /t/${TOKEN}`,
      contexts: { nextjs: { request_path: `/t/${TOKEN}`, router_path: "/t/[token]" } },
      exception: {
        values: [{ type: "Error", value: "duplicate key (0803 123 4567)", mechanism: { type: "x", data: { a: "ada@example.com" } }, stacktrace: { frames: [{ filename: "a.ts", vars: { email: "ada@example.com" } }] } }],
      },
    } as ErrorEvent);
    const sent = JSON.stringify(event);
    for (const secret of ["ada", "0803", "102.89", TOKEN, "cookie"]) expect(sent).not.toContain(secret);
    expect(event.request).toEqual({ method: "POST" });
    expect(event.contexts?.nextjs).toEqual({ router_path: "/t/[token]" });
    expect(event.exception?.values?.[0]?.stacktrace?.frames?.[0]?.filename).toBe("a.ts");
  });

  it("scrubs URLs in spans but keeps Sentry's identifiers and timings", () => {
    const release = "2070898aa0d3b1f7c9e8d7c6b5a4938271605f4e";
    const span = cleanSpan({
      name: `GET /t/${TOKEN}`,
      attributes: {
        "url.full": `https://db.test/rest/v1/customers?email=eq.ada@example.com`, "url.query": "email=ada", "client.address": "102.89.1.1",
        "http.request.header.cookie": "s=1", "sentry.release": release, "http.response.status_code": 200, "next.route": "/t/[token]",
      },
    });
    expect(span).toEqual({
      name: "GET /t/[token]",
      attributes: { "url.full": "https://db.test/rest/v1/customers?[query]", "sentry.release": release, "http.response.status_code": 200, "next.route": "/t/[token]" },
    });
  });

  it("keeps SQL readable without its values", () => {
    const sql = "select crm.fn_submit_cleaning_request_v2($1, ?, 'ada@example.com') where email = $2";
    const clean = "select crm.fn_submit_cleaning_request_v2($1, ?, ?) where email = $2";
    expect(cleanSpan({ name: sql, attributes: { "db.query.text": sql } })).toEqual({ name: clean, attributes: { "db.query.text": clean } });
  });

  it("scrubs logs and drops objects", () => {
    const log = cleanLog({ level: "error", message: "failed ada@example.com", attributes: { "sentry.message.parameter.0": "+234 803 123 4567", obj: { email: "ada@example.com" } } } as Log);
    expect(log.message).toBe("failed [email]");
    expect(log.attributes).toEqual({ "sentry.message.parameter.0": "[number]" });
    expect(cleanAttributes({ list: ["ada@example.com", 2] })).toEqual({ list: ["[email]", 2] });
  });
});

describe("browser errors", () => {
  it("turns a location into a stack frame", () => {
    expect(browserFrame("/_next/static/chunks/a.js:1:200")).toEqual({ filename: "/_next/static/chunks/a.js", lineno: 1, colno: 200, in_app: true });
    expect(browserFrame("nonsense")).toBeNull();
  });
});
