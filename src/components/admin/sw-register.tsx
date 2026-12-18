"use client";

import { useEffect, useState } from "react";

/** Registers the admin service worker and shows an Update ready bar when a new version waits (ADM-009). */
export function SwRegister() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  useEffect(() => {
    try {
      const t = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Lagos" }).format(new Date());
      if (navigator.onLine) localStorage.setItem("ts.admin.lastSync", t);
    } catch {}
    if (!("serviceWorker" in navigator)) return;
    let reg: ServiceWorkerRegistration | undefined;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/admin" })
      .then((r) => {
        reg = r;
        if (r.waiting && navigator.serviceWorker.controller) setWaiting(r.waiting);
        r.addEventListener("updatefound", () => {
          const sw = r.installing;
          sw?.addEventListener("statechange", () => {
            if (sw.state === "installed" && navigator.serviceWorker.controller) setWaiting(sw);
          });
        });
      })
      .catch(() => {});
    // Reload only when a new worker replaces an existing one (an update), never on first install.
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloaded = false;
    const onChange = () => {
      if (reloaded || !hadController) return;
      reloaded = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onChange);
    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", onChange);
      void reg;
    };
  }, []);

  if (!waiting) return null;
  return (
    <div role="status" className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 flex items-center justify-between gap-3 rounded-card bg-grey-950 px-4 py-3 text-small text-white lg:bottom-4 lg:left-auto lg:w-96">
      <span>An update is ready.</span>
      <button type="button" onClick={() => waiting.postMessage("SKIP_WAITING")} className="min-h-11 rounded-input bg-white px-4 font-semibold text-grey-950">
        Update now
      </button>
    </div>
  );
}
