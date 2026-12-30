"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ChatKind, ChatMessage } from "@/domain/crm/chat-types";
import { cn } from "@/lib/cn";
import { ChatComposer, type Outgoing } from "./chat-composer";
import { Bubble, DateSeparator, dayKey } from "./chat-bubbles";

export type ThreadMeta = { status: "open" | "closed"; otherReadAt: string | null };
type Local = ChatMessage & { state?: "sending" | "failed"; localUrl?: string; outgoing?: Outgoing };

export type ChatRoomProps = {
  side: "visitor" | "staff";
  threadUrl: string;
  sendUrl: string;
  initial: { messages: ChatMessage[] } & ThreadMeta;
  /** Turns the poll response into messages and meta. */
  read: (json: unknown) => { messages: ChatMessage[] } & ThreadMeta;
  onMeta?: (meta: ThreadMeta) => void;
  closedNote: string;
  placeholder?: string;
  className?: string;
};

// Every 3 s while the chat is active, every 30 s when idle: quick when it matters, light on the host's function calls.
const ACTIVE_MS = 3000;
const IDLE_MS = 30_000;
const ACTIVE_WINDOW_MS = 2 * 60_000;
const OVERLAP_MS = 60_000;

function merge(list: Local[], incoming: ChatMessage[]): Local[] {
  if (!incoming.length) return list;
  const byId = new Map(list.map((m) => [m.id, m]));
  for (const m of incoming) {
    const prior = byId.get(m.id);
    byId.set(m.id, prior?.localUrl ? { ...m, localUrl: prior.localUrl } : m);
  }
  return [...byId.values()].sort((a, b) => (a.state && !b.state ? 1 : !a.state && b.state ? -1 : a.createdAt.localeCompare(b.createdAt)));
}

/**
 * D-078: one chat, like WhatsApp: newest at the bottom, ticks that turn burgundy when read, photos, documents and voice
 * notes. Polls every 3 seconds while active and every 30 when idle (no socket to keep open), and sends with a client key so a
 * retry never duplicates a message.
 */
export function ChatRoom({ side, threadUrl, sendUrl, initial, read, onMeta, closedNote, placeholder, className }: ChatRoomProps) {
  const [messages, setMessages] = useState<Local[]>(initial.messages);
  const [meta, setMeta] = useState<ThreadMeta>({ status: initial.status, otherReadAt: initial.otherReadAt });
  const [offline, setOffline] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const latest = useRef(initial.messages.at(-1)?.createdAt ?? null);
  const activeAt = useRef(0);
  const touch = useCallback(() => {
    activeAt.current = Date.now();
  }, []);
  const mine = side === "visitor" ? "visitor" : "staff";

  const scrollToEnd = useCallback((smooth = false) => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto" });
  }, []);

  useLayoutEffect(() => scrollToEnd(), [scrollToEnd]);
  useEffect(() => {
    if (stick.current) scrollToEnd(true);
  }, [messages.length, scrollToEnd]);

  const poll = useCallback(async () => {
    const after = latest.current ? new Date(new Date(latest.current).getTime() - OVERLAP_MS).toISOString() : "";
    const url = `${threadUrl}?read=1${after ? `&after=${encodeURIComponent(after)}` : ""}`;
    const res = await fetch(url, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      setOffline(!res);
      return;
    }
    setOffline(false);
    const t = read(await res.json());
    const newest = t.messages.at(-1)?.createdAt;
    if (newest && (!latest.current || newest > latest.current)) {
      latest.current = newest;
      activeAt.current = Date.now();
    }
    setMessages((list) => merge(list, t.messages));
    const next = { status: t.status, otherReadAt: t.otherReadAt };
    setMeta(next);
    onMeta?.(next);
  }, [threadUrl, read, onMeta]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const loop = async () => {
      if (document.visibilityState === "visible") await poll();
      if (!stopped) timer = setTimeout(loop, Date.now() - activeAt.current < ACTIVE_WINDOW_MS ? ACTIVE_MS : IDLE_MS);
    };
    const wake = () => {
      if (document.visibilityState === "visible") {
        activeAt.current = Date.now();
        clearTimeout(timer);
        void loop();
      }
    };
    activeAt.current = Date.now();
    timer = setTimeout(loop, 400);
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
    };
  }, [poll]);

  const deliver = useCallback(async (o: Outgoing, localId: string) => {
    const form = new FormData();
    form.set("kind", o.kind);
    form.set("body", o.body);
    form.set("clientKey", localId);
    if (o.file) form.set("file", o.file, o.fileName ?? "file");
    if (o.duration) form.set("duration", String(o.duration));
    const res = await fetch(sendUrl, { method: "POST", body: form }).catch(() => null);
    const json = (await res?.json().catch(() => null)) as (ChatMessage & { error?: { message: string } }) | null;
    if (!res?.ok || !json || json.error) {
      setMessages((list) => list.map((m) => (m.id === localId ? { ...m, state: "failed" } : m)));
      return json?.error?.message ?? "Not sent. Check your connection and try again.";
    }
    if (!latest.current || json.createdAt > latest.current) latest.current = json.createdAt;
    setMessages((list) => {
      // Keep the local preview so a just-sent photo or voice note does not flash while the stored copy loads.
      const localUrl = list.find((x) => x.id === localId)?.localUrl;
      return merge(list.filter((m) => m.id !== localId), [json]).map((m) => (m.id === json.id && localUrl ? { ...m, localUrl } : m));
    });
    setMeta((v) => ({ ...v, status: "open" }));
    return null;
  }, [sendUrl]);

  const send = useCallback(async (o: Outgoing): Promise<string | null> => {
    const id = crypto.randomUUID();
    const localUrl = o.file && o.kind !== "document" ? URL.createObjectURL(o.file) : undefined;
    const pending: Local = {
      id, sender: mine, kind: o.kind as ChatKind, body: o.body, fileType: o.file?.type ?? null, fileName: o.fileName ?? null,
      fileBytes: o.file?.size ?? null, duration: o.duration ?? null, createdAt: new Date().toISOString(), author: null, state: "sending", localUrl, outgoing: o,
    };
    stick.current = true;
    activeAt.current = Date.now();
    setMessages((list) => [...list, pending]);
    return deliver(o, id);
  }, [mine, deliver]);

  const retry = useCallback((m: Local) => {
    if (!m.outgoing) return;
    setMessages((list) => list.map((x) => (x.id === m.id ? { ...x, state: "sending" } : x)));
    void deliver(m.outgoing, m.id);
  }, [deliver]);

  const onScroll = () => {
    const el = scroller.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  };

  const days = messages.map((m) => dayKey(m.createdAt));
  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", className)}>
      <div ref={scroller} onScroll={onScroll} className="chat-wall min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-6"
        role="log" aria-live="polite" aria-relevant="additions" aria-label="Messages">
        <ol className="mx-auto flex max-w-3xl flex-col gap-1.5">
          {messages.map((m, i) => {
            const sep = i === 0 || days[i] !== days[i - 1];
            const prev = messages[i - 1];
            const grouped = !sep && prev?.sender === m.sender && prev.author === m.author;
            return (
              <li key={m.id} className={cn("flex flex-col", !grouped && "mt-2")}>
                {sep && <DateSeparator iso={m.createdAt} />}
                <Bubble m={m} mine={m.sender === mine} side={side} grouped={grouped} readAt={meta.otherReadAt}
                  state={m.state} localUrl={m.localUrl} onRetry={m.state === "failed" ? () => retry(m) : undefined} onMediaLoad={() => stick.current && scrollToEnd()} />
              </li>
            );
          })}
        </ol>
      </div>
      {offline && <p role="status" className="bg-warning-50 px-4 py-2 text-center text-small text-warning-700">You are offline. New messages show when you reconnect.</p>}
      {meta.status === "closed" && <p className="bg-white px-4 pt-3 text-center text-small text-grey-500">{closedNote}</p>}
      <ChatComposer onSend={send} onActivity={touch} placeholder={placeholder} />
    </div>
  );
}
