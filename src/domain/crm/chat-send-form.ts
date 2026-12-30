import "server-only";
import { DomainError } from "@/lib/db/errors";
import { checkChatFile, cleanFileName, CHAT_FILE_MAX_BYTES, VOICE_MAX_SECONDS, type ChatFileKind } from "@/lib/chat-file";
import type { SendInput } from "./messages";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** One multipart chat message: kind, body, clientKey and, for a photo, document or voice note, one file. */
export async function readSendForm(request: Request): Promise<SendInput> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > CHAT_FILE_MAX_BYTES + 64 * 1024) throw new DomainError("VALIDATION_FAILED", "That file is over 5 MB. Send a smaller copy.");
  const form = await request.formData().catch(() => null);
  if (!form) throw new DomainError("VALIDATION_FAILED", "Type a message or choose a file.");
  const kind = String(form.get("kind") ?? "text");
  if (!["text", "image", "document", "voice"].includes(kind)) throw new DomainError("VALIDATION_FAILED", "That message type is not supported.");
  const clientKey = String(form.get("clientKey") ?? "").toLowerCase();
  if (!UUID.test(clientKey)) throw new DomainError("VALIDATION_FAILED", "Send the message again.");
  const body = String(form.get("body") ?? "").trim();
  if (body.length > 4000) throw new DomainError("VALIDATION_FAILED", "That message is too long. Split it into two.");
  if (kind === "text") {
    if (!body) throw new DomainError("VALIDATION_FAILED", "Type a message first.");
    return { kind, body, clientKey };
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw new DomainError("VALIDATION_FAILED", "Choose a file to send.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkChatFile(bytes, kind as ChatFileKind);
  if (!check.ok) throw new DomainError("VALIDATION_FAILED", check.message);
  let duration: number | null = null;
  if (kind === "voice") {
    duration = Math.round(Number(form.get("duration") ?? 0));
    if (!Number.isFinite(duration) || duration < 1) duration = 1;
    if (duration > VOICE_MAX_SECONDS) throw new DomainError("VALIDATION_FAILED", "Voice notes can be up to 10 minutes.");
  }
  const name = kind === "document" ? cleanFileName(file.name, check.file.ext) : `${kind === "voice" ? "Voice note" : "Photo"}.${check.file.ext}`;
  return { kind: kind as SendInput["kind"], body: kind === "voice" ? "" : body, clientKey, file: { bytes, info: check.file, name, duration } };
}
