/**
 * D-075 (PRD section 22, NFR-PERF-02): browser error capture and site-wide analytics listeners, as one function that
 * the root layout serialises into its pre-paint inline script. Running before React boots means:
 *  - errors before hydration are caught too, including `/_next/` scripts that fail to load on a weak connection;
 *  - no React component and no extra script request on any page for something that only attaches listeners.
 *
 * The function must stay self-contained: it is sent as source (`String(observabilityBootstrap)`), so it may not use
 * imports, outer variables, async/await or classes. Unit tests run this exact function with a fake window.
 * The server scrubs every report again (`src/lib/error-scrub.ts`, `/api/errors`).
 *
 * - Errors: `/api/errors` by sendBeacon, at most 5 a page, scrubbed of emails, phone numbers, long numbers, URL
 *   queries and tokens. Error boundaries report through `window.__tsReport("boundary", error, digest)`.
 * - cta_clicked: any `a[data-cta]` (every ButtonLink), with the business its target belongs to.
 * - form_started: the first focus inside a `form[data-track-form]`, once per form.
 * Events go through `window.va`, which exists only on Vercel deployments, so elsewhere nothing is sent.
 */

export type BootstrapWindow = {
  addEventListener: (type: string, fn: (ev: never) => void, capture?: boolean) => void;
  location: { pathname: string; origin: string };
  navigator: { sendBeacon?: (url: string, body: string) => boolean };
  fetch: (url: string, init: Record<string, unknown>) => Promise<unknown>;
  va?: (command: "event", payload: { name: string; data: Record<string, string | number> }) => void;
  __tsReport?: (kind: "error" | "unhandledrejection" | "boundary", error: unknown, digest?: string) => void;
};
export type BootstrapDocument = { addEventListener: (type: string, fn: (ev: never) => void, capture?: boolean) => void };

type Target = { closest?: (sel: string) => Element | null; tagName?: string; src?: string } | null;

export function observabilityBootstrap(w: BootstrapWindow, d: BootstrapDocument): void {
  let sent = 0;

  function scrub(text: string, max: number): string {
    return text
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
      .replace(/\?[^\s)'"]*/g, "?[query]")
      .replace(/\+?\d[\d\s().-]{6,}\d/g, "[number]")
      .replace(/\d{6,}/g, "[number]")
      .replace(/\b[A-Za-z0-9_-]{24,}\b/g, "[token]")
      .slice(0, max);
  }

  function frames(stack: string | undefined): string[] {
    const out: string[] = [];
    if (!stack) return out;
    const lines = stack.split("\n");
    for (let i = 0; i < lines.length && out.length < 5; i++) {
      const m = lines[i]!.match(/(?:https?:\/\/[^/\s]+)?(\/[^\s():?]+):(\d+):(\d+)/);
      if (m) out.push(m[1] + ":" + m[2] + ":" + m[3]);
    }
    return out;
  }

  function report(kind: "error" | "unhandledrejection" | "boundary", error: unknown, digest?: string): void {
    if (sent >= 5) return;
    sent += 1;
    const e = error && typeof error === "object" && "message" in error ? (error as { name?: string; message?: string; stack?: string }) : { message: typeof error === "string" ? error : "Non-error thrown" };
    const payload: Record<string, unknown> = {
      kind: kind,
      name: scrub(String(e.name || "Error"), 80),
      message: scrub(String(e.message || ""), 300),
      frames: frames(e.stack),
      path: w.location.pathname.slice(0, 200),
    };
    if (digest) payload.digest = String(digest).slice(0, 80);
    const body = JSON.stringify(payload);
    try {
      if (!(w.navigator.sendBeacon && w.navigator.sendBeacon("/api/errors", body))) {
        w.fetch("/api/errors", { method: "POST", body: body, keepalive: true, headers: { "content-type": "application/json" } }).catch(function () {});
      }
    } catch {
      // A reporter must never throw.
    }
  }
  w.__tsReport = report;

  // Capture phase: also sees resource errors, which do not bubble. Only our own scripts count as a failed load.
  w.addEventListener(
    "error",
    function (ev: { target?: Target | BootstrapWindow; error?: unknown; message?: string }) {
      const t = ev.target as Target;
      if (t && (t as unknown) !== w && t.tagName === "SCRIPT") {
        const src = String(t.src || "");
        if (src.indexOf("/_next/") !== -1) report("error", { name: "ChunkLoadError", message: "Script did not load: " + src.replace(w.location.origin, "") });
        return;
      }
      if (t && (t as unknown) !== w && t.tagName) return; // images, styles: not errors in our code
      // Cross-origin script errors arrive as "Script error." with no detail: nothing useful to send.
      if (!ev.error && /^Script error\.?$/.test(String(ev.message || ""))) return;
      report("error", ev.error || ev.message);
    },
    true,
  );
  w.addEventListener("unhandledrejection", function (ev: { reason?: unknown }) {
    report("unhandledrejection", ev.reason);
  });

  function unitFor(path: string): string {
    const p = path.split(/[?#]/)[0] || "";
    const map: [string, string][] = [
      ["/services/crystal-clean", "crystal_clean"],
      ["/services/coaching", "coaching"],
      ["/services/training", "training"],
      ["/work-with-thelma/speaking", "speaking"],
      ["/work-with-thelma/compere", "compere"],
      ["/work-with-thelma/productions", "productions"],
      ["/jobs", "recruitment"],
      ["/herhaven/conference", "events"],
      ["/events", "events"],
      ["/herhaven", "herhaven"],
      ["/newsletter", "newsletter"],
    ];
    for (let i = 0; i < map.length; i++) if (p.indexOf(map[i]![0]) === 0) return map[i]![1];
    return "site";
  }

  function ctaIdFor(href: string): string {
    try {
      const u = new URL(href, "https://x.invalid");
      return u.hostname === "x.invalid" ? u.pathname.toLowerCase() : "external";
    } catch {
      return "unknown";
    }
  }

  function send(name: string, data: Record<string, string | number>): void {
    if (!w.va) return;
    const out: Record<string, string | number> = {};
    for (const k in data) {
      const v = data[k];
      if (typeof v === "number" ? isFinite(v) : /^[a-z0-9_./-]{0,80}$/.test(String(v))) out[k] = v as string | number;
    }
    w.va("event", { name: name, data: out });
  }

  d.addEventListener(
    "click",
    function (ev: { target?: Target }) {
      const t = ev.target;
      const a = t && t.closest ? t.closest("a[data-cta]") : null;
      if (!a) return;
      const href = a.getAttribute("href") || "";
      send("cta_clicked", { unit: unitFor(href), cta_id: ctaIdFor(href), page: w.location.pathname.toLowerCase() });
    },
    true,
  );

  const started: Element[] = [];
  d.addEventListener("focusin", function (ev: { target?: Target }) {
    const t = ev.target;
    const form = t && t.closest ? t.closest("form[data-track-form]") : null;
    if (!form || started.indexOf(form) !== -1) return;
    started.push(form);
    send("form_started", { form_id: form.getAttribute("data-track-form") || "", unit: form.getAttribute("data-unit") || "site" });
  });
}
