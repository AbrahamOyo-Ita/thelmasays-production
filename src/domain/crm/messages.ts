import "server-only";
import { randomUUID } from "node:crypto";
import { databaseConfigured, withTx, type Actor } from "@/lib/db/server";
import { DomainError } from "@/lib/db/errors";
import { demoAllowed } from "@/lib/demo";
import { hashGuestToken, newGuestToken } from "@/lib/guest-token";
import type { ChatFile } from "@/lib/chat-file";
import { toMessage, type ChatKind, type ChatMessage, type GuestThread, type StaffConversation, type StaffThread } from "./chat-types";
import * as demo from "./messages-demo";

/**
 * D-078: website chat. Visitors hold a private token in an httpOnly cookie (only its hash is stored); the server calls
 * the visitor functions with the service role after hashing it. Staff calls run as the signed-in user, so the
 * database checks `messages.reply` for the conversation's business on every read and write.
 */
export const CHAT_COOKIE = "ts_chat";
export const CHAT_COOKIE_MAX_AGE = 180 * 24 * 60 * 60;

type UserActor = Extract<Actor, { kind: "user" }>;

/** Live database, the labelled preview (D-007), or nothing. */
export function chatMode(): "live" | "demo" | "off" {
  if (databaseConfigured()) return "live";
  return demoAllowed() ? "demo" : "off";
}

function requireOn() {
  const mode = chatMode();
  if (mode === "off") throw new DomainError("SERVICE_UNAVAILABLE", "Chat is not available right now. Email or WhatsApp us instead.");
  return mode;
}

export type StartInput = { topic: string; name: string; email: string | null; phone: string | null; body: string; idempotencyKey: string };

/** Starts a chat and returns a fresh private token for the visitor's cookie. A replay of the same form gets a new token too. */
export async function startConversation(input: StartInput): Promise<{ token: string; reference: string; created: boolean }> {
  const { token, hash } = newGuestToken();
  if (requireOn() === "demo") return { token, ...demo.start(hash, input) };
  return withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ conversation_id: string; reference: string; created: boolean }>(
      "select * from crm.fn_start_conversation($1, $2, $3, $4, $5, $6, $7::uuid)",
      [input.topic, input.name, input.email, input.phone, input.body, hash, input.idempotencyKey],
    );
    const row = rows[0];
    if (!row) throw new DomainError("INTERNAL", "The chat could not be started.");
    // The first response may never have reached the visitor: the idempotency key proves it is the same person.
    if (!row.created) await tx.query("select crm.fn_issue_conversation_token($1, $2)", [row.conversation_id, hash]);
    return { token, reference: row.reference, created: row.created };
  });
}

function guestHash(token: string | undefined): Buffer {
  const hash = hashGuestToken(token);
  if (!hash) throw new DomainError("NOT_FOUND", "This chat link is not valid any more. Start a new chat from the contact page.");
  return hash;
}

function toGuestThread(j: Record<string, unknown>): GuestThread {
  return {
    reference: String(j.reference), status: j.status as GuestThread["status"], topic: String(j.topic), unit: String(j.unit),
    name: (j.name as string | null) ?? null,
    staffReadAt: j.staff_read_at ? new Date(String(j.staff_read_at)).toISOString() : null,
    messages: ((j.messages as Record<string, unknown>[]) ?? []).map(toMessage),
  };
}

/** The visitor's thread, or null when the token opens nothing. `after` returns only newer messages (polling). */
export async function guestThread(token: string | undefined, after?: Date | null, markRead = false): Promise<GuestThread | null> {
  const hash = hashGuestToken(token);
  if (!hash) return null;
  if (requireOn() === "demo") return demo.guestThread(hash, after ?? null, markRead);
  return withTx({ kind: "service" }, async (tx) => {
    if (markRead) await tx.query("select crm.fn_guest_mark_read($1)", [hash]);
    const { rows } = await tx.query<{ t: Record<string, unknown> | null }>("select crm.fn_guest_thread($1, $2) as t", [hash, after ?? null]);
    return rows[0]?.t ? toGuestThread(rows[0].t) : null;
  });
}

export type SendInput = { kind: ChatKind; body: string; clientKey: string; file?: { bytes: Uint8Array; info: ChatFile; name: string; duration: number | null } };

/** Storage path for an attachment: the conversation's own folder and a random name. */
const filePath = (conversationId: string, info: ChatFile) => `chat/${conversationId}/${randomUUID()}.${info.ext}`;

type Put = (path: string, bytes: Uint8Array, type: string) => Promise<void>;

function fileArgs(input: SendInput, path: string | null) {
  const f = input.file;
  return [input.kind, input.body, path, f?.info.type ?? null, f ? f.name : null, f?.bytes.byteLength ?? null, input.kind === "voice" ? f?.duration ?? null : null, input.clientKey];
}

export async function guestSend(token: string | undefined, input: SendInput, put: Put): Promise<ChatMessage> {
  const hash = guestHash(token);
  if (requireOn() === "demo") return demo.send(demo.byHash(hash), "visitor", null, input, put);
  const conversationId = await withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ id: string | null }>("select crm.fn_guest_conversation_id($1) as id", [hash]);
    return rows[0]?.id ?? null;
  });
  if (!conversationId) throw new DomainError("NOT_FOUND", "This chat link is not valid any more. Start a new chat from the contact page.");
  const path = input.file ? filePath(conversationId, input.file.info) : null;
  if (path && input.file) await put(path, input.file.bytes, input.file.info.type);
  return withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ id: string }>("select crm.fn_guest_send_message($1, $2, $3, $4, $5, $6, $7, $8, $9::uuid) as id", [hash, ...fileArgs(input, path)]);
    return oneMessage(tx, rows[0]!.id);
  });
}

async function oneMessage(tx: { query: <R extends object>(q: string, v: unknown[]) => Promise<{ rows: R[] }> }, id: string): Promise<ChatMessage> {
  const { rows } = await tx.query<Record<string, unknown>>(
    "select id, sender, kind, body, file_type, file_name, file_bytes, duration_seconds as duration, created_at, null as author from crm.messages where id = $1",
    [id],
  );
  return toMessage(rows[0]!);
}

/** The stored file for a message, if this visitor's chat holds it. */
export async function guestFile(token: string | undefined, messageId: string): Promise<{ path: string; type: string; name: string | null } | null> {
  const hash = hashGuestToken(token);
  if (!hash) return null;
  if (chatMode() === "demo") return demo.file(messageId, demo.byHash(hash, false));
  if (chatMode() !== "live") return null;
  return withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ path: string; type: string; name: string | null }>(
      "select m.file_path as path, m.file_type as type, m.file_name as name from crm.messages m where m.id = $1 and m.file_path is not null and m.conversation_id = crm.fn_guest_conversation_id($2)",
      [messageId, hash],
    );
    return rows[0] ?? null;
  });
}

// ------------------------------------------------------------------ staff

export async function staffConversations(actor: UserActor | null, status: "open" | "closed" | "all" = "open"): Promise<{ items: StaffConversation[]; unread: number }> {
  if (!actor) return demo.list(status);
  return withTx(actor, async (tx) => {
    const list = await tx.query<{ id: string; reference: string; topic: string; unit: string; status: "open" | "closed"; name: string; email: string | null; phone: string | null; last_message_at: Date; last_message_preview: string; last_sender: StaffConversation["lastSender"]; unread: boolean }>(
        "select * from crm.fn_staff_conversations($1, 300)", [status]);
    const count = await tx.query<{ n: number }>("select crm.fn_staff_unread_count() as n");
    return {
      unread: count.rows[0]?.n ?? 0,
      items: list.rows.map((r) => ({
        id: r.id, reference: r.reference, topic: r.topic, unit: r.unit, status: r.status, name: r.name, email: r.email, phone: r.phone,
        lastMessageAt: r.last_message_at.toISOString(), preview: r.last_message_preview, lastSender: r.last_sender, unread: r.unread,
      })),
    };
  });
}

/** For the nav badge. Null when it cannot be read: the badge then hides rather than showing a wrong number. */
export async function staffUnread(actor: UserActor | null): Promise<number | null> {
  if (!actor) return demo.list("open").unread;
  return withTx(actor, async (tx) => (await tx.query<{ n: number }>("select crm.fn_staff_unread_count() as n")).rows[0]?.n ?? 0).catch(() => null);
}

export async function staffThread(actor: UserActor | null, id: string, after?: Date | null, markRead = false): Promise<StaffThread> {
  if (!actor) return demo.staffThread(id, after ?? null, markRead);
  return withTx(actor, async (tx) => {
    if (markRead) await tx.query("select crm.fn_staff_mark_read($1)", [id]);
    const { rows } = await tx.query<{ t: Record<string, unknown> }>("select crm.fn_staff_thread($1, $2) as t", [id, after ?? null]);
    const j = rows[0]!.t;
    const contact = (j.contact ?? {}) as StaffThread["contact"];
    return {
      id: String(j.id), reference: String(j.reference), status: j.status as StaffThread["status"], topic: String(j.topic), unit: String(j.unit),
      customerId: String(j.customer_id), visitorReadAt: j.visitor_read_at ? new Date(String(j.visitor_read_at)).toISOString() : null,
      createdAt: new Date(String(j.created_at)).toISOString(), contact: { name: contact.name ?? "Visitor", email: contact.email ?? null, phone: contact.phone ?? null },
      messages: ((j.messages as Record<string, unknown>[]) ?? []).map(toMessage),
    };
  });
}

export async function staffSend(actor: UserActor | null, id: string, input: SendInput, put: Put, authorName: string): Promise<ChatMessage> {
  if (!actor) return demo.send(demo.byId(id), "staff", authorName, input, put);
  // Checks the permission before anything is stored.
  await withTx(actor, (tx) => tx.query("select crm.require_conversation($1)", [id]));
  const path = input.file ? filePath(id, input.file.info) : null;
  if (path && input.file) await put(path, input.file.bytes, input.file.info.type);
  return withTx(actor, async (tx) => {
    const { rows } = await tx.query<{ id: string }>("select crm.fn_staff_send_message($1, $2, $3, $4, $5, $6, $7, $8, $9::uuid) as id", [id, ...fileArgs(input, path)]);
    return { ...(await oneMessage(tx, rows[0]!.id)), author: authorName };
  });
}

export async function staffTransition(actor: UserActor | null, id: string, to: "open" | "closed"): Promise<void> {
  if (!actor) return demo.transition(id, to);
  await withTx(actor, (tx) => tx.query("select crm.fn_conversation_transition($1, $2::crm.conversation_status)", [id, to]));
}

/** RLS decides: a staff member only finds files in chats their role may answer. */
export async function staffFile(actor: UserActor | null, messageId: string): Promise<{ path: string; type: string; name: string | null } | null> {
  if (!actor) return demo.file(messageId, null);
  return withTx(actor, async (tx) => {
    const { rows } = await tx.query<{ path: string; type: string; name: string | null }>(
      "select file_path as path, file_type as type, file_name as name from crm.messages where id = $1 and file_path is not null", [messageId]);
    return rows[0] ?? null;
  });
}
