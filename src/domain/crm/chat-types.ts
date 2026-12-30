/** D-078: shared by the contact page, the visitor chat and the admin Messages screens. No server code here. */

export const CHAT_TOPICS = [
  { key: "speaking", label: "Book Thelma to speak" },
  { key: "compere", label: "Book Thelma to host" },
  { key: "crystal-clean", label: "Cleaning" },
  { key: "coaching", label: "Coaching" },
  { key: "productions", label: "Event or content production" },
  { key: "recruitment", label: "Hiring staff" },
  { key: "training", label: "Training" },
  { key: "herhaven", label: "HerHaven" },
  { key: "conference", label: "Events and tickets" },
  { key: "general", label: "Something else" },
] as const;

export type ChatTopic = (typeof CHAT_TOPICS)[number]["key"];

export const topicLabel = (key: string) => CHAT_TOPICS.find((t) => t.key === key)?.label ?? "General question";

export type ChatSender = "visitor" | "staff" | "system";
export type ChatKind = "text" | "image" | "document" | "voice";

export type ChatMessage = {
  id: string;
  sender: ChatSender;
  kind: ChatKind;
  body: string;
  fileType: string | null;
  fileName: string | null;
  fileBytes: number | null;
  duration: number | null;
  createdAt: string;
  /** Staff messages only: the team member's name (first name for visitors). */
  author: string | null;
};

export type GuestThread = {
  reference: string;
  status: "open" | "closed";
  topic: string;
  unit: string;
  name: string | null;
  /** When the team last read the chat: the visitor's ticks turn burgundy up to here. */
  staffReadAt: string | null;
  messages: ChatMessage[];
};

export type StaffConversation = {
  id: string;
  reference: string;
  topic: string;
  unit: string;
  status: "open" | "closed";
  name: string;
  email: string | null;
  phone: string | null;
  lastMessageAt: string;
  preview: string;
  lastSender: ChatSender;
  unread: boolean;
};

export type StaffThread = {
  id: string;
  reference: string;
  status: "open" | "closed";
  topic: string;
  unit: string;
  customerId: string;
  visitorReadAt: string | null;
  createdAt: string;
  contact: { name: string; email: string | null; phone: string | null };
  messages: ChatMessage[];
};

/** The database returns snake case JSON; this is the one place it becomes the app's shape. */
export function toMessage(m: Record<string, unknown>): ChatMessage {
  return {
    id: String(m.id),
    sender: m.sender as ChatSender,
    kind: m.kind as ChatKind,
    body: String(m.body ?? ""),
    fileType: (m.file_type as string | null) ?? null,
    fileName: (m.file_name as string | null) ?? null,
    fileBytes: (m.file_bytes as number | null) ?? null,
    duration: (m.duration as number | null) ?? null,
    createdAt: new Date(String(m.created_at)).toISOString(),
    author: (m.author as string | null) ?? null,
  };
}

export type EnquiryDraft = { topic: string; name: string; email: string; phone: string; message: string };

/** The prefilled WhatsApp or email text, built from what the visitor typed on the contact page. */
export function enquiryText(d: EnquiryDraft): string {
  const lines = [`Hello ThelmaSays, I need help with: ${topicLabel(d.topic)}.`];
  if (d.message.trim()) lines.push("", d.message.trim());
  const who = [d.name.trim() && `Name: ${d.name.trim()}`, d.email.trim() && `Email: ${d.email.trim()}`, d.phone.trim() && `Phone: ${d.phone.trim()}`].filter(Boolean);
  if (who.length) lines.push("", ...(who as string[]));
  return lines.join("\n");
}

export function enquirySubject(d: EnquiryDraft): string {
  const name = d.name.trim();
  return `${topicLabel(d.topic)} enquiry${name ? ` from ${name}` : ""}`;
}
