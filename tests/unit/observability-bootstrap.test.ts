import { describe, expect, it } from "vitest";
import { observabilityBootstrap } from "@/lib/observability-bootstrap";
import { scrub } from "@/lib/error-scrub";

type Listener = (ev: unknown) => void;

/** Runs the bootstrap from its source text, exactly as the root layout ships it, against a fake window and document. */
function boot() {
  const win: Record<string, Listener[]> = {};
  const doc: Record<string, Listener[]> = {};
  const beacons: Record<string, unknown>[] = [];
  const events: { name: string; data: Record<string, unknown> }[] = [];
  const w = {
    addEventListener: (t: string, f: Listener) => (win[t] ??= []).push(f),
    location: { pathname: "/Services/Crystal-Clean", origin: "https://thelmasays.com" },
    navigator: { sendBeacon: (_u: string, body: string) => (beacons.push(JSON.parse(body)), true) },
    fetch: () => Promise.resolve(),
    va: (_c: string, p: { name: string; data: Record<string, unknown> }) => events.push(p),
    __tsReport: undefined as undefined | ((kind: string, e: unknown, digest?: string) => void),
  };
  const d = { addEventListener: (t: string, f: Listener) => (doc[t] ??= []).push(f) };
  new Function("window", "document", `(${String(observabilityBootstrap)})(window, document);`)(w, d);
  const link = (href: string) => ({ closest: (sel: string) => (sel === "a[data-cta]" ? { getAttribute: () => href } : null) });
  const field = (formId: string, unit: string, form = { getAttribute: (n: string) => (n === "data-track-form" ? formId : unit) }) => ({
    closest: (sel: string) => (sel === "form[data-track-form]" ? form : null),
  });
  return { w, win, doc, beacons, events, link, field };
}

describe("observability bootstrap: errors (D-075)", () => {
  it("reports an uncaught error scrubbed, with frames and the path, the same as the server would scrub it", () => {
    const { w, win, beacons } = boot();
    const err = new Error("Failed for ada.obi@example.com on +234 801 234 5678 at /pay/INV?token=abc");
    err.stack = "Error: x\n    at Foo (https://thelmasays.com/_next/static/chunks/abc.js:1:4407)";
    win.error![0]!({ target: w, error: err, message: err.message });
    expect(beacons).toHaveLength(1);
    expect(beacons[0]).toMatchObject({ kind: "error", name: "Error", path: "/Services/Crystal-Clean", frames: ["/_next/static/chunks/abc.js:1:4407"] });
    expect(beacons[0]!.message).toBe(scrub(err.message, 300));
    expect(JSON.stringify(beacons[0])).not.toMatch(/ada\.obi|801|token=abc/);
  });

  it("ignores opaque cross-origin errors, images and third-party scripts; flags our own scripts that fail to load", () => {
    const { w, win, beacons } = boot();
    win.error![0]!({ target: w, message: "Script error." });
    win.error![0]!({ target: { tagName: "IMG", src: "https://thelmasays.com/a.jpg" } });
    win.error![0]!({ target: { tagName: "SCRIPT", src: "https://thelmasays.com/_vercel/insights/script.js" } });
    win.error![0]!({ target: { tagName: "SCRIPT", src: "https://thelmasays.com/_next/static/chunks/abc.js" } });
    expect(beacons).toEqual([expect.objectContaining({ kind: "error", name: "ChunkLoadError", message: "Script did not load: /_next/static/chunks/abc.js" })]);
  });

  it("reports rejections and boundary errors with their digest, and stops at five a page", () => {
    const { w, win, beacons } = boot();
    win.unhandledrejection![0]!({ reason: new TypeError("nope") });
    w.__tsReport!("boundary", new Error("render failed"), "12345abc");
    expect(beacons[0]).toMatchObject({ kind: "unhandledrejection", name: "TypeError", message: "nope" });
    expect(beacons[1]).toMatchObject({ kind: "boundary", digest: "12345abc" });
    for (let i = 0; i < 10; i++) w.__tsReport!("boundary", new Error("again"));
    expect(beacons).toHaveLength(5);
  });
});

describe("observability bootstrap: analytics (PRD section 22)", () => {
  it("sends cta_clicked with the business, the path only and the page, never a query", () => {
    const { doc, events, link } = boot();
    doc.click![0]!({ target: link("/services/crystal-clean/request?name=Ada") });
    doc.click![0]!({ target: link("/work-with-thelma/compere") });
    doc.click![0]!({ target: link("/herhaven/conference") });
    doc.click![0]!({ target: link("/herhaven") });
    doc.click![0]!({ target: link("/jobs/employers") });
    doc.click![0]!({ target: link("https://wa.me/234?text=Hello%20Ada") });
    doc.click![0]!({ target: { closest: () => null } });
    expect(events.map((e) => e.data)).toEqual([
      { unit: "crystal_clean", cta_id: "/services/crystal-clean/request", page: "/services/crystal-clean" },
      { unit: "compere", cta_id: "/work-with-thelma/compere", page: "/services/crystal-clean" },
      { unit: "events", cta_id: "/herhaven/conference", page: "/services/crystal-clean" },
      { unit: "herhaven", cta_id: "/herhaven", page: "/services/crystal-clean" },
      { unit: "recruitment", cta_id: "/jobs/employers", page: "/services/crystal-clean" },
      { unit: "site", cta_id: "external", page: "/services/crystal-clean" },
    ]);
    expect(events.every((e) => e.name === "cta_clicked")).toBe(true);
  });

  it("sends form_started once per form and drops values that are not short codes", () => {
    const { doc, events, field } = boot();
    const form = { getAttribute: (n: string) => (n === "data-track-form" ? "newsletter" : "newsletter") };
    doc.focusin![0]!({ target: field("", "", form) });
    doc.focusin![0]!({ target: field("", "", form) });
    doc.focusin![0]!({ target: field("Ada Obi", "site") });
    expect(events).toEqual([
      { name: "form_started", data: { form_id: "newsletter", unit: "newsletter" } },
      { name: "form_started", data: { unit: "site" } },
    ]);
  });

  it("sends nothing where the analytics script is absent", () => {
    const { w, doc, events, link } = boot();
    w.va = undefined as never;
    doc.click![0]!({ target: link("/contact") });
    expect(events).toHaveLength(0);
  });
});
