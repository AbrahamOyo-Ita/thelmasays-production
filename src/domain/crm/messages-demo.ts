import "server-only";
import { randomUUID } from "node:crypto";
import { DomainError } from "@/lib/db/errors";
import { makeReference } from "@/lib/reference";
import { CHAT_TOPICS, type ChatMessage, type ChatSender, type GuestThread, type StaffConversation, type StaffThread } from "./chat-types";
import type { SendInput, StartInput } from "./messages";

/**
 * D-007 / D-078: the chat preview when no database is connected (local demo, CI). Memory only, labelled demo in the
 * UI, gone on restart. It mirrors the database rules that matter to the screens: idempotent sends, reopen on reply,
 * read receipts and unread counts.
 */
type Conv = {
  id: string; reference: string; topic: string; status: "open" | "closed"; name: string; email: string | null; phone: string | null;
  hashes: Set<string>; messages: (ChatMessage & { path: string | null })[]; staffReadAt: string | null; visitorReadAt: string | null; key: string | null;
};

const g = globalThis as unknown as { __tsChatDemo?: Map<string, Conv> };

function store(): Map<string, Conv> {
  if (g.__tsChatDemo) return g.__tsChatDemo;
  const m = new Map<string, Conv>();
  const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();
  const seed = (name: string, topic: string, lines: [ChatSender, string, number][]) => {
    const id = randomUUID();
    m.set(id, {
      id, reference: makeReference("MS"), topic, status: "open", name, email: `${name.split(" ")[0]!.toLowerCase()}@example.com`, phone: null,
      hashes: new Set(), staffReadAt: null, visitorReadAt: at(1), key: null,
      messages: lines.map(([sender, body, ago]) => ({ id: randomUUID(), sender, kind: "text", body, fileType: null, fileName: null, fileBytes: null,
        duration: null, createdAt: at(ago), author: sender === "staff" ? "Thelma" : null, path: null })),
    });
  };
  seed("Ada Demo", "crystal-clean", [["visitor", "Hello, can you deep clean a three bedroom flat in Calabar this Saturday?", 42]]);
  seed("Tolu Demo", "speaking", [
    ["visitor", "We would love Thelma to speak at our women in business brunch in March.", 300],
    ["staff", "Thank you, Tolu. Could you share the date, the venue and the size of the audience?", 290],
    ["visitor", "Saturday 14 March, about 120 guests. I can send the brief as a PDF.", 12],
  ]);
  return (g.__tsChatDemo = m);
}

const hex = (b: Buffer) => b.toString("hex");

export function byHash(hash: Buffer, required = true): Conv | null {
  for (const c of store().values()) if (c.hashes.has(hex(hash))) return c;
  if (required) throw new DomainError("NOT_FOUND", "This chat link is not valid any more. Start a new chat from the contact page.");
  return null;
}

export function byId(id: string): Conv {
  const c = store().get(id);
  if (!c) throw new DomainError("NOT_FOUND", "Conversation not found.");
  return c;
}

export function start(hash: Buffer, input: StartInput): { reference: string; created: boolean } {
  const s = store();
  const prior = [...s.values()].find((c) => c.key === input.idempotencyKey);
  if (prior) { prior.hashes.add(hex(hash)); return { reference: prior.reference, created: false }; }
  if (!CHAT_TOPICS.some((t) => t.key === input.topic)) throw new DomainError("VALIDATION_FAILED", "Choose what you need help with.");
  const id = randomUUID();
  const now = new Date().toISOString();
  const first = input.name.trim().split(/\s+/)[0];
  s.set(id, {
    id, reference: makeReference("MS"), topic: input.topic, status: "open", name: input.name.trim(), email: input.email, phone: input.phone,
    hashes: new Set([hex(hash)]), staffReadAt: null, visitorReadAt: now, key: input.idempotencyKey,
    messages: [
      { id: randomUUID(), sender: "visitor", kind: "text", body: input.body.trim(), fileType: null, fileName: null, fileBytes: null, duration: null, createdAt: now, author: null, path: null },
      { id: randomUUID(), sender: "system", kind: "text", body: `Thank you, ${first}. Your message is with the team, and a person replies right here. ${input.email ? "You can close this page: we email you when we reply." : "Keep this page, or come back to it from the same phone, to see the reply."}`,
        fileType: null, fileName: null, fileBytes: null, duration: null, createdAt: now, author: null, path: null },
    ],
  });
  return { reference: s.get(id)!.reference, created: true };
}

const strip = ({ path: _path, ...m }: ChatMessage & { path: string | null }): ChatMessage => m;
const newer = (c: Conv, after: Date | null) => c.messages.filter((m) => !after || new Date(m.createdAt) > after).map(strip);

export function guestThread(hash: Buffer, after: Date | null, markRead: boolean): GuestThread | null {
  const c = byHash(hash, false);
  if (!c) return null;
  if (markRead) c.visitorReadAt = new Date().toISOString();
  return { reference: c.reference, status: c.status, topic: c.topic, unit: "ThelmaSays", name: c.name.split(" ")[0] ?? null, staffReadAt: c.staffReadAt,
    messages: newer(c, after).map((m) => (m.sender === "staff" ? { ...m, author: (m.author ?? "ThelmaSays").split(" ")[0]! } : m)) };
}

export async function send(c: Conv | null, sender: "visitor" | "staff", author: string | null, input: SendInput,
  put: (path: string, bytes: Uint8Array, type: string) => Promise<void>): Promise<ChatMessage> {
  if (!c) throw new DomainError("NOT_FOUND", "Conversation not found.");
  const prior = c.messages.find((m) => m.id === input.clientKey);
  if (prior) return strip(prior);
  if (input.kind === "text" && !input.body.trim()) throw new DomainError("VALIDATION_FAILED", "Type a message first.");
  const f = input.file;
  const path = f ? `chat/${c.id}/${randomUUID()}.${f.info.ext}` : null;
  if (f && path) await put(path, f.bytes, f.info.type);
  const now = new Date().toISOString();
  const m = { id: input.clientKey, sender, kind: input.kind, body: input.body.trim(), fileType: f?.info.type ?? null, fileName: f ? f.name : null,
    fileBytes: f?.bytes.byteLength ?? null, duration: input.kind === "voice" ? f?.duration ?? null : null, createdAt: now, author, path };
  c.messages.push(m);
  if (c.status === "closed") c.status = "open";
  if (sender === "visitor") c.visitorReadAt = now; else c.staffReadAt = now;
  return strip(m);
}

export function file(messageId: string, only: Conv | null): { path: string; type: string; name: string | null } | null {
  for (const c of only ? [only] : store().values()) {
    const m = c.messages.find((x) => x.id === messageId);
    if (m?.path && m.fileType) return { path: m.path, type: m.fileType, name: m.fileName };
  }
  return null;
}

const last = (c: Conv) => c.messages.filter((m) => m.sender !== "system").at(-1) ?? c.messages.at(-1)!;
const unread = (c: Conv) => last(c).sender === "visitor" && (!c.staffReadAt || c.staffReadAt < last(c).createdAt);

export function list(status: "open" | "closed" | "all"): { items: StaffConversation[]; unread: number } {
  const all = [...store().values()];
  const items = all.filter((c) => status === "all" || c.status === status).map((c) => {
    const l = last(c);
    const preview = l.kind === "text" ? l.body.slice(0, 140) : { image: "Photo", document: "Document", voice: "Voice note" }[l.kind];
    return { id: c.id, reference: c.reference, topic: c.topic, unit: CHAT_TOPICS.find((t) => t.key === c.topic)?.label ?? "General", status: c.status,
      name: c.name, email: c.email, phone: c.phone, lastMessageAt: l.createdAt, preview, lastSender: l.sender, unread: unread(c) };
  }).sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
  return { items, unread: all.filter(unread).length };
}

export function staffThread(id: string, after: Date | null, markRead: boolean): StaffThread {
  const c = byId(id);
  if (markRead) c.staffReadAt = new Date().toISOString();
  return { id: c.id, reference: c.reference, status: c.status, topic: c.topic, unit: CHAT_TOPICS.find((t) => t.key === c.topic)?.label ?? "General",
    customerId: "", visitorReadAt: c.visitorReadAt, createdAt: c.messages[0]!.createdAt, contact: { name: c.name, email: c.email, phone: c.phone }, messages: newer(c, after) };
}

export function transition(id: string, to: "open" | "closed"): void {
  byId(id).status = to;
}
