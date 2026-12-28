"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { platformOf, track } from "@/lib/analytics";

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

type Env = { platform: "ios" | "android" | "desktop"; standalone: boolean };
const SERVER_ENV: Env = { platform: "desktop", standalone: false };
let cachedEnv: Env | null = null;
function readEnv(): Env {
  if (cachedEnv) return cachedEnv;
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  cachedEnv = { platform: ios ? "ios" : /Android/i.test(ua) ? "android" : "desktop", standalone };
  return cachedEnv;
}
const noopSubscribe = () => () => {};

type PushState = "checking" | "unsupported" | "ios-install-first" | "ready" | "denied" | "subscribing" | "subscribed" | "error";

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Save this device on the server so real alerts reach it. Preview without sign-in (503 or 401) keeps the test push only. */
async function register(sub: PushSubscription): Promise<void> {
  const res = await fetch("/api/push/subscriptions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subscription: sub.toJSON() }) });
  if (res.ok || res.status === 503 || res.status === 401) return;
  throw new Error("register failed");
}

/**
 * ADM-002 install onboarding and ADM-003 enable notifications.
 * Permission is only ever requested from the button tap, never on load.
 */
export function DeviceSetup() {
  const { platform, standalone } = useSyncExternalStore(noopSubscribe, readEnv, () => SERVER_ENV);
  const [installEvt, setInstallEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const [push, setPush] = useState<PushState>("checking");
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const { platform: p, standalone: sa } = readEnv();
    const ios = p === "ios";
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    const onInstalled = () => {
      setInstallEvt(null);
      void track("pwa_installed", { platform: platformOf(navigator.userAgent) });
    };
    window.addEventListener("appinstalled", onInstalled);

    Promise.resolve().then(async () => {
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) return setPush(ios && !sa ? "ios-install-first" : "unsupported");
      if (Notification.permission === "denied") return setPush("denied");
      const reg = await navigator.serviceWorker.getRegistration("/admin");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) await register(sub).catch(() => {});
      setPush(sub ? "subscribed" : "ready");
    }).catch(() => setPush("error"));

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function enable() {
    setMessage(null);
    setPush("subscribing");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setPush(perm === "denied" ? "denied" : "ready");
      const reg = (await navigator.serviceWorker.getRegistration("/admin")) ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/admin" }));
      await navigator.serviceWorker.ready;
      const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!key) throw new Error("missing key");
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
      await register(sub);
      void track("push_enabled", { platform: platformOf(navigator.userAgent) });
      setPush("subscribed");
      setMessage({ tone: "ok", text: "Notifications are on for this device." });
    } catch {
      setPush("error");
      setMessage({ tone: "err", text: "We could not turn on notifications. Check your connection and try again." });
    }
  }

  async function sendTest() {
    setSending(true);
    setMessage(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/admin");
      const sub = await reg?.pushManager.getSubscription();
      if (!sub) {
        setPush("ready");
        throw new Error("no subscription");
      }
      const res = await fetch("/api/push/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subscription: sub.toJSON() }) });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(body?.error?.message ?? "failed");
      }
      setMessage({ tone: "ok", text: "Sent. It should arrive in a few seconds, even with the app closed." });
    } catch (e) {
      setMessage({ tone: "err", text: e instanceof Error && e.message.length > 12 ? e.message : "The test did not send. Try again in a moment." });
    } finally {
      setSending(false);
    }
  }

  async function disable() {
    const reg = await navigator.serviceWorker.getRegistration("/admin");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      // Tell the server first, so no alert is sent to a device that turned them off.
      await fetch("/api/push/subscriptions", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
      await sub.unsubscribe();
    }
    setPush("ready");
    setMessage({ tone: "ok", text: "Notifications are off for this device." });
  }

  const installed = standalone;

  return (
    <section aria-labelledby="setup-title" className="rounded-panel bg-white p-5 shadow-panel md:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="setup-title" className="font-sans text-base font-semibold">
            Set up this phone
          </h2>
          <p className="mt-1 text-small text-grey-500">Install the app, then turn on alerts for payments and requests.</p>
        </div>
      </div>

      <ol className="mt-5 space-y-4">
        <li className="flex gap-3">
          <StepDot done={installed} n={1} />
          <div className="flex-1">
            <p className="font-semibold">Install ThelmaSays Business</p>
            {installed ? (
              <p className="text-small text-grey-500">Installed. You are using the app.</p>
            ) : platform === "ios" ? (
              <ol className="mt-2 space-y-1.5 text-small text-grey-700">
                <li>
                  1. Tap the <strong>Share</strong> button <ShareGlyph /> in Safari.
                </li>
                <li>
                  2. Choose <strong>Add to Home Screen</strong>.
                </li>
                <li>
                  3. Open <strong>ThelmaSays</strong> from your home screen, then come back to this card.
                </li>
              </ol>
            ) : installEvt ? (
              <Button
                className="mt-2"
                variant="secondary"
                onClick={async () => {
                  await installEvt.prompt();
                  setInstallEvt(null);
                }}
              >
                Install app
              </Button>
            ) : (
              <p className="text-small text-grey-500">Open your browser menu and choose Install app or Add to Home screen.</p>
            )}
          </div>
        </li>
        <li className="flex gap-3">
          <StepDot done={push === "subscribed"} n={2} />
          <div className="flex-1">
            <p className="font-semibold">Turn on notifications</p>
            {push === "checking" && <p className="text-small text-grey-500">Checking this device…</p>}
            {push === "ios-install-first" && <p className="text-small text-grey-500">On iPhone, notifications work once the app is installed (iOS 16.4 or later). Finish step 1 first.</p>}
            {push === "unsupported" && <p className="text-small text-grey-500">This browser cannot receive push notifications. Try Chrome on Android or Safari on iPhone.</p>}
            {push === "denied" && <p className="text-small text-grey-500">Notifications are blocked. Allow them for this site in your phone settings, then reload.</p>}
            {(push === "ready" || push === "subscribing" || push === "error") && (
              <Button className="mt-2" onClick={enable} loading={push === "subscribing"} loadingLabel="Turning on notifications">
                Enable notifications
              </Button>
            )}
            {push === "subscribed" && (
              <div className="mt-2 flex flex-wrap gap-2">
                <Button onClick={sendTest} loading={sending} loadingLabel="Sending test notification">
                  Send test notification
                </Button>
                <Button variant="ghost" onClick={disable}>
                  Turn off
                </Button>
              </div>
            )}
          </div>
        </li>
      </ol>
      <p aria-live="polite" className={cn("mt-4 text-small empty:hidden", message?.tone === "err" ? "text-danger-700" : "text-success-700")}>
        {message?.text}
      </p>
    </section>
  );
}

function StepDot({ done, n }: { done: boolean; n: number }) {
  return (
    <span aria-hidden="true" className={cn("grid size-7 shrink-0 place-items-center rounded-full text-micro font-bold", done ? "bg-success-700 text-white" : "bg-pink-100 text-burgundy-700")}>
      {done ? "✓" : n}
    </span>
  );
}

function ShareGlyph() {
  return (
    <svg aria-label="Share icon" role="img" viewBox="0 0 24 24" width="16" height="16" className="inline align-text-bottom" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M12 3v12M8 7l4-4 4 4M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7" />
    </svg>
  );
}
