"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { checkInAction, lookupAction, manifestAction, statsAction, syncAction, type ScanOutcome } from "@/app/admin/(app)/events/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import type { CheckInStats, LookupRow } from "@/domain/evt/tickets";
import { cn } from "@/lib/cn";
import { admitLocally, applySync, emptyDoor, markUsed, mergeManifest, sha256Hex, type DoorState } from "@/lib/offline-door";
import { tokenFromScan } from "@/lib/ticket-scan";

type Shown = ScanOutcome & { offline?: boolean };
const withTimeout = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);

function loadDoor(key: string): DoorState {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...emptyDoor(), ...(JSON.parse(raw) as DoorState) } : emptyDoor();
  } catch {
    return emptyDoor();
  }
}
function deviceId(): string {
  try {
    let d = localStorage.getItem("door:device");
    if (!d) localStorage.setItem("door:device", (d = crypto.randomUUID().slice(0, 8)));
    return d;
  } catch {
    return "unknown";
  }
}

type Detector = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> };
declare global {
  interface Window { BarcodeDetector?: new (o: { formats: string[] }) => Detector }
}

const time = (d: Date | string) => new Intl.DateTimeFormat("en-NG", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Lagos" }).format(new Date(d));

/** EVT-101..105: phone camera scanner, full-bleed result, manual lookup and a live count. Works with the camera off too. */
export function Scanner({ eventId, eventName, initial }: { eventId: string; eventName: string; initial: CheckInStats }) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const busy = useRef(false);
  const last = useRef<{ text: string; at: number }>({ text: "", at: 0 });
  const [camera, setCamera] = useState<"off" | "starting" | "on" | "denied" | "unsupported">("off");
  const [result, setResult] = useState<Shown | null>(null);
  // D-043: the phone keeps the event's ticket list so scanning goes on without signal.
  const key = `door:${eventId}`;
  const door = useRef<DoorState>(emptyDoor());
  const [doorView, setDoorView] = useState({ tickets: 0, pending: 0, clashes: 0, online: true, ready: false });
  const save = useCallback((next: DoorState) => {
    door.current = next;
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* storage full or blocked: still works in memory */ }
    setDoorView((v) => ({ ...v, tickets: Object.keys(next.entries).length, pending: next.queue.length, clashes: next.clashes, ready: next.at !== null }));
  }, [key]);
  const [stats, setStats] = useState(initial);
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<LookupRow[] | null>(null);
  const [searching, setSearching] = useState(false);

  const refresh = useCallback(async () => {
    const s = await statsAction(eventId).catch(() => null);
    if (s) setStats(s);
  }, [eventId]);

  // Keep the list fresh and send offline admissions whenever there is signal.
  const tick = useCallback(async () => {
    const online = navigator.onLine;
    setDoorView((v) => ({ ...v, online }));
    if (!online) return;
    const pending = door.current.queue;
    if (pending.length) {
      const results = await withTimeout(syncAction(eventId, pending, deviceId()), 15000).catch(() => null);
      if (results) save(applySync(door.current, pending, results));
    }
    const m = await withTimeout(manifestAction(eventId, door.current.at), 15000).catch(() => null);
    if (m) save(mergeManifest(door.current, m.entries, m.at));
    void refresh();
  }, [eventId, refresh, save]);

  useEffect(() => {
    void Promise.resolve().then(() => { save(loadDoor(key)); return tick(); });
    const t = setInterval(tick, 10000);
    const up = () => void tick();
    const down = () => setDoorView((v) => ({ ...v, online: false }));
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => { clearInterval(t); window.removeEventListener("online", up); window.removeEventListener("offline", down); };
  }, [key, save, tick]);

  const show = useCallback((r: Shown) => {
    setResult(r);
    if (r.ok && r.result === "admitted") navigator.vibrate?.(80);
    else navigator.vibrate?.([60, 60, 60]);
    void refresh();
  }, [refresh]);

  const submit = useCallback(async (by: { token: string } | { ticketId: string }) => {
    if (busy.current) return;
    busy.current = true;
    try {
      if ("ticketId" in by) {
        show(await checkInAction(eventId, by));
        return;
      }
      const token = tokenFromScan(by.token);
      if (!token) return show({ ok: true, result: "not_valid" });
      const hash = await sha256Hex(token);
      if (navigator.onLine) {
        try {
          const r = await withTimeout(checkInAction(eventId, { token }), 4000);
          if (r.ok && r.result !== "not_valid") save(markUsed(door.current, hash, new Date(r.usedAt).toISOString()));
          if (r.ok || !/sign in/i.test(r.message)) return show(r);
        } catch {
          // Weak signal: fall through and decide on this phone.
        }
      }
      if (!door.current.at) return show({ ok: false, message: "No signal, and this phone has no ticket list yet. Connect once to download it." });
      const { state, outcome } = admitLocally(door.current, hash, new Date());
      save(state);
      setDoorView((v) => ({ ...v, online: false }));
      show(outcome.result === "not_valid" ? { ok: true, result: "not_valid", offline: true }
        : { ok: true, result: outcome.result, attendeeFirstName: outcome.firstName!, ticketType: outcome.ticketType!, usedAt: new Date(outcome.usedAt!), offline: true });
    } catch {
      show({ ok: false, message: "That did not work. Scan again." });
    } finally {
      busy.current = false;
    }
  }, [eventId, show, save]);

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setCamera("off");
  }, []);
  useEffect(() => stop, [stop]);

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) return setCamera("unsupported");
    setCamera("starting");
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      const v = video.current!;
      v.srcObject = stream.current;
      await v.play();
      setCamera("on");
    } catch {
      setCamera("denied");
    }
  }

  // Scan loop: the built-in detector where there is one (Android Chrome), jsQR elsewhere (iPhone Safari).
  useEffect(() => {
    if (camera !== "on") return;
    let raf = 0;
    let stopped = false;
    let decode: ((img: ImageData) => string | null) | null = null;
    const native = window.BarcodeDetector ? new window.BarcodeDetector({ formats: ["qr_code"] }) : null;
    if (!native) void import("jsqr").then((m) => { decode = (img) => m.default(img.data, img.width, img.height, { inversionAttempts: "dontInvert" })?.data ?? null; });
    const tick = async () => {
      if (stopped) return;
      const v = video.current;
      if (v && v.readyState >= 2 && !busy.current && !result) {
        let text: string | null = null;
        if (native) text = (await native.detect(v).catch(() => []))[0]?.rawValue ?? null;
        else if (decode && canvas.current) {
          const c = canvas.current;
          const w = 480, h = Math.round((v.videoHeight / v.videoWidth) * 480) || 480;
          c.width = w; c.height = h;
          const ctx = c.getContext("2d", { willReadFrequently: true })!;
          ctx.drawImage(v, 0, 0, w, h);
          text = decode(ctx.getImageData(0, 0, w, h));
        }
        const now = Date.now();
        if (text && !(text === last.current.text && now - last.current.at < 4000)) {
          last.current = { text, at: now };
          await submit({ token: text });
        }
      }
      raf = window.setTimeout(() => requestAnimationFrame(tick), 120) as unknown as number;
    };
    tick();
    return () => { stopped = true; clearTimeout(raf); };
  }, [camera, result, submit]);

  // The result covers the screen; it clears itself so the next person can step up.
  useEffect(() => {
    if (!result) return;
    const t = setTimeout(() => setResult(null), result.ok && result.result === "admitted" ? 2200 : 4000);
    return () => clearTimeout(t);
  }, [result]);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setSearching(true);
    setRows(await lookupAction(eventId, query).catch(() => []));
    setSearching(false);
  }

  const pct = stats.sold ? Math.round((stats.admitted / stats.sold) * 100) : 0;

  return (
    <div className="flex flex-col gap-5">
      <p role="status" className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 rounded-card px-4 py-3 text-small font-semibold",
        doorView.online ? "bg-white text-grey-700" : "bg-warning-50 text-warning-700")}>
        <span aria-hidden="true" className={cn("size-2 rounded-full", doorView.online ? "bg-success-700" : "bg-warning-700")} />
        {doorView.online ? "Online" : "No signal. Scanning on this phone"}
        <span className="font-normal">
          {doorView.ready ? `${doorView.tickets} tickets saved for offline` : "Downloading the ticket list"}
          {doorView.pending ? ` · ${doorView.pending} to sync` : ""}
          {doorView.clashes ? ` · ${doorView.clashes} let in twice while offline` : ""}
        </span>
      </p>

      <section aria-labelledby="count-title" className="rounded-card bg-grey-950 p-5 text-white">
        <h2 id="count-title" className="sr-only">Live count</h2>
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-micro text-grey-300">Checked in</p>
            <p className="tabular font-display text-[3rem] leading-none" aria-live="polite">{stats.admitted}<span className="text-[1.5rem] text-grey-300"> / {stats.sold}</span></p>
          </div>
          <p className="tabular text-right text-small text-grey-300">{stats.lastMinute} in the last minute<br />{stats.capacity} capacity</p>
        </div>
        <div aria-hidden="true" className="mt-4 h-2 overflow-hidden rounded-pill bg-white/15">
          <div className="h-full rounded-pill bg-pink-300 transition-[width] duration-200" style={{ width: `${pct}%` }} />
        </div>
        {stats.types.length > 1 && (
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-micro text-grey-300">
            {stats.types.map((t) => <li key={t.name} className="tabular">{t.name}: {t.admitted} / {t.sold}</li>)}
          </ul>
        )}
      </section>

      <section aria-labelledby="scan-title" className="rounded-card bg-white p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 id="scan-title" className="font-semibold">Scan tickets</h2>
          {camera === "on" && <button type="button" onClick={stop} className="inline-flex min-h-11 items-center text-small font-semibold text-grey-700 underline underline-offset-4">Stop camera</button>}
        </div>
        <div className={cn("relative mt-4 aspect-square w-full overflow-hidden rounded-card bg-grey-950", camera === "on" ? "" : "hidden")}>
          <video ref={video} playsInline muted className="size-full object-cover" aria-label={`Camera view for ${eventName}`} />
          <div aria-hidden="true" className="pointer-events-none absolute inset-[18%] rounded-card border-2 border-white/80" />
        </div>
        <canvas ref={canvas} className="hidden" />
        {camera !== "on" && (
          <div className="mt-4 flex flex-col items-start gap-3">
            <Button type="button" onClick={start} loading={camera === "starting"}>Start camera</Button>
            {camera === "denied" && <p role="alert" className="text-small text-danger-700">The camera is blocked. Allow camera access for this site in your browser settings, or look people up by name below.</p>}
            {camera === "unsupported" && <p role="alert" className="text-small text-danger-700">This browser cannot use the camera. Look people up by name below.</p>}
          </div>
        )}
      </section>

      <section aria-labelledby="lookup-title" className="rounded-card bg-white p-5">
        <h2 id="lookup-title" className="font-semibold">Find by name or reference</h2>
        <form onSubmit={search} className="mt-3 flex gap-2" role="search">
          <label htmlFor="lookup" className="sr-only">Name or order reference</label>
          <Input id="lookup" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ada, or TK-7K3Q9" autoComplete="off" minLength={2} />
          <Button type="submit" variant="secondary" loading={searching}>Search</Button>
        </form>
        {rows && (rows.length === 0 ? (
          <p className="mt-3 text-small text-grey-500">{doorView.online ? "Nobody found. Check the spelling, or ask for their order reference." : "Search needs signal. Scanning still works offline."}</p>
        ) : (
          <ul className="mt-3 divide-y divide-grey-200">
            {rows.map((r) => (
              <li key={r.ticketId} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{r.attendee}</span>
                  <span className="tabular block text-micro text-grey-500">{r.ticketType} · {r.reference}{r.status === "used" && r.usedAt ? ` · in at ${time(r.usedAt)}` : ""}</span>
                </span>
                {r.status === "valid" ? (
                  <Button type="button" variant="secondary" onClick={async () => { await submit({ ticketId: r.ticketId }); setRows(await lookupAction(eventId, query)); }}>
                    Admit<span className="sr-only"> {r.attendee}</span>
                  </Button>
                ) : <span className="text-small font-semibold text-grey-500">Checked in</span>}
              </li>
            ))}
          </ul>
        ))}
      </section>

      {result && <ResultScreen result={result} onClose={() => setResult(null)} />}
    </div>
  );
}

function ResultScreen({ result, onClose }: { result: Shown; onClose: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const view = !result.ok
    ? { tone: "bg-grey-950", title: "Could not check", detail: result.message }
    : result.result === "admitted"
      ? { tone: "bg-success-700", title: `Welcome, ${result.attendeeFirstName}`, detail: result.ticketType }
      : result.result === "already_used"
        ? { tone: "bg-warning-700", title: "Already checked in", detail: `${result.attendeeFirstName}, ${result.ticketType}, at ${time(result.usedAt)}` }
        : { tone: "bg-danger-700", title: "Not a valid ticket", detail: "This code is not for this event, or the ticket was cancelled." };
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="scan-result-title" aria-describedby="scan-result-detail"
      className={cn("fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 px-8 text-center text-white animate-[fade-up_180ms_cubic-bezier(0.22,1,0.36,1)] motion-reduce:animate-none", view.tone)}>
      <p id="scan-result-title" className="font-display text-[2.75rem] leading-[1.05] tracking-[-0.02em] md:text-[4rem]">{view.title}</p>
      <p id="scan-result-detail" className="text-lg">{view.detail}</p>
      {result.offline && <p className="text-small text-white/90">Checked on this phone. It syncs when the signal returns.</p>}
      <button ref={ref} type="button" onClick={onClose} className="mt-6 inline-flex min-h-12 items-center rounded-input border border-white/70 px-6 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
        Next ticket
      </button>
    </div>
  );
}
