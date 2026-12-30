"use client";

import { useCallback, useState } from "react";
import type { GuestThread } from "@/domain/crm/chat-types";
import { ChatRoom, type ThreadMeta } from "./chat-room";

const read = (json: unknown) => {
  const t = json as GuestThread;
  return { messages: t.messages, status: t.status, otherReadAt: t.staffReadAt };
};

/** The visitor's side of a website chat (D-078). */
export function VisitorChat({ thread }: { thread: GuestThread }) {
  const [status, setStatus] = useState(thread.status);
  const onMeta = useCallback((m: ThreadMeta) => setStatus(m.status), []);
  return (
    <>
      <span className="sr-only" role="status">{status === "closed" ? "This chat is closed." : ""}</span>
      <ChatRoom side="visitor" threadUrl="/api/chat/thread" sendUrl="/api/chat/send" read={read} onMeta={onMeta}
        initial={{ messages: thread.messages, status: thread.status, otherReadAt: thread.staffReadAt }}
        closedNote="The team marked this chat as done. Send a message to open it again." placeholder="Message the team" />
    </>
  );
}
