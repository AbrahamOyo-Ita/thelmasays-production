import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { guestFile, guestSend, guestThread, staffConversations, staffFile, staffSend, staffThread, staffTransition, staffUnread, startConversation } from "@/domain/crm/messages";
import { runCustomerMail } from "@/domain/ntf/customer-mail";
import { sniffChatFile } from "@/lib/chat-file";
import type { EmailMessage } from "@/lib/email";
import { memoryStore } from "@/lib/storage";
import { adminDb, closeAdmin, count, createUser } from "./helpers";

afterAll(closeAdmin);

const origin = "https://staging.example.test";
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(64).fill(7)]);
const asUser = (u: { id: string; email: string }) => ({ kind: "user" as const, userId: u.id, email: u.email, aal: "aal2" as const, authenticatedAt: Date.now() });

async function mail() {
  const sent: EmailMessage[] = [];
  await runCustomerMail({ origin, sendEmail: async (m) => { sent.push(m); return `msg_${sent.length}`; } }, { limit: 2000 });
  return sent;
}

/** Ages the reply events of one chat past the one-minute grace, as if the visitor had walked away. */
async function ageReplies(conversationId: string) {
  // Events are append-only (a trigger refuses updates); the test superuser steps around it for this one change.
  const c = await adminDb().connect();
  try {
    await c.query("begin");
    await c.query("set local session_replication_role = replica");
    await c.query("update core.domain_events set occurred_at = now() - interval '2 minutes' where aggregate_id = $1 and type = 'chat.reply.sent'", [conversationId]);
    await c.query("commit");
  } finally {
    c.release();
  }
}

/** D-078: website chat from the contact page to the admin Messages screen and back, with files and the reply email. */
describe("website chat (D-078)", () => {
  it("a visitor starts a chat, sends a photo, the right team replies, and the visitor is emailed only when they have not seen it", async () => {
    const email = `${randomUUID().slice(0, 8)}@example.test`;
    const key = randomUUID();
    const store = memoryStore();
    const put = store.put.bind(store);

    const started = await startConversation({ topic: "crystal-clean", name: "Ada Chat", email, phone: null, body: "Can you clean on Saturday?", idempotencyKey: key });
    expect(started.reference).toMatch(/^MS-[2-9A-Z]{5}$/);
    expect(started.created).toBe(true);
    const thread = await guestThread(started.token);
    expect(thread?.messages.map((m) => m.sender)).toEqual(["visitor", "system"]);
    expect(thread?.messages[1]?.body).toContain("we email you when we reply");

    // A retried form (the first answer was lost) opens the same chat with a new private token.
    const again = await startConversation({ topic: "crystal-clean", name: "Ada Chat", email, phone: null, body: "Can you clean on Saturday?", idempotencyKey: key });
    expect(again).toMatchObject({ reference: started.reference, created: false });
    expect((await guestThread(again.token))?.reference).toBe(started.reference);
    expect(await guestThread("x".repeat(43))).toBeNull();

    const photo = await guestSend(started.token, { kind: "image", body: "The kitchen", clientKey: randomUUID(), file: { bytes: jpeg, info: sniffChatFile(jpeg)!, name: "Photo.jpg", duration: null } }, put);
    expect(photo).toMatchObject({ kind: "image", body: "The kitchen", fileType: "image/jpeg" });
    const conversationId = (await adminDb().query<{ id: string }>("select id from crm.conversations where reference = $1", [started.reference])).rows[0]!.id;
    expect([...store.files.keys()]).toEqual([expect.stringMatching(new RegExp(`^chat/${conversationId}/[0-9a-f-]{36}\\.jpg$`))]);

    const cc = await createUser("unit_manager", "crystal-clean", "Grace Cleaner");
    const co = await createUser("unit_manager", "coaching", "Coach Other");
    const list = await staffConversations(asUser(cc), "open");
    expect(list.items.find((c) => c.id === conversationId)).toMatchObject({ unread: true, name: "Ada Chat", preview: "Photo: The kitchen" });
    expect((await staffConversations(asUser(co), "all")).items.some((c) => c.id === conversationId)).toBe(false);
    await expect(staffThread(asUser(co), conversationId)).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Files: the visitor and the right team open them; another business and other visitors do not.
    expect(await guestFile(started.token, photo.id)).toMatchObject({ type: "image/jpeg" });
    expect(await staffFile(asUser(cc), photo.id)).toMatchObject({ type: "image/jpeg" });
    expect(await staffFile(asUser(co), photo.id)).toBeNull();
    const stranger = await startConversation({ topic: "general", name: "Bisi Other", email: null, phone: "+2348039876543", body: "Hello", idempotencyKey: randomUUID() });
    expect(await guestFile(stranger.token, photo.id)).toBeNull();

    const opened = await staffThread(asUser(cc), conversationId, null, true);
    expect(opened.contact).toEqual({ name: "Ada Chat", email, phone: null });
    expect(await staffUnread(asUser(cc))).toBe(0);
    const reply = await staffSend(asUser(cc), conversationId, { kind: "text", body: "Saturday works. We will send a quote.", clientKey: randomUUID() }, put, "Grace Cleaner");
    expect(reply.sender).toBe("staff");
    expect((await guestThread(started.token))?.messages.at(-1)).toMatchObject({ body: "Saturday works. We will send a quote.", author: "Grace" });

    // Within the first minute nothing is emailed: the visitor may still be on the page.
    expect((await mail()).filter((m) => m.to === email)).toEqual([]);
    await ageReplies(conversationId);
    const sent = (await mail()).filter((m) => m.to === email);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.subject).toBe(`New reply to your message (${started.reference})`);
    expect(sent[0]!.text).toContain("Saturday works. We will send a quote.");
    expect(sent[0]!.text).toMatch(new RegExp(`${origin}/chat/open\\?t=[\\w-]{43}`));
    expect((await mail()).filter((m) => m.to === email)).toEqual([]);

    // The link in the email opens the same chat.
    const link = sent[0]!.text.match(/chat\/open\?t=([\w-]{43})/)![1]!;
    expect((await guestThread(link))?.reference).toBe(started.reference);

    // Seen on the site before the email went out: no email.
    await guestThread(started.token, null, true);
    await staffSend(asUser(cc), conversationId, { kind: "text", body: "Quote is on its way.", clientKey: randomUUID() }, put, "Grace Cleaner");
    await guestThread(started.token, null, true);
    await ageReplies(conversationId);
    expect((await mail()).filter((m) => m.to === email)).toEqual([]);
    expect(await count("select 1 from ntf.customer_emails where template = 'chat_reply' and status = 'skipped' and record_id = $1", [conversationId])).toBe(1);

    // Done, then a visitor message reopens it, through the transition function with history.
    await staffTransition(asUser(cc), conversationId, "closed");
    expect((await staffConversations(asUser(cc), "closed")).items.some((c) => c.id === conversationId)).toBe(true);
    await guestSend(started.token, { kind: "text", body: "One more thing", clientKey: randomUUID() }, put);
    expect(await count("select 1 from crm.conversation_status_history where conversation_id = $1", [conversationId])).toBe(3);
    expect(await count("select 1 from core.domain_events where aggregate_id = $1 and payload ?| array['email', 'name', 'body']", [conversationId])).toBe(0);
  });
});
