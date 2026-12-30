import { describe, expect, it } from "vitest";
import { checkChatFile, cleanFileName, formatBytes, formatDuration, sniffChatFile, CHAT_FILE_MAX_BYTES } from "@/lib/chat-file";
import { enquirySubject, enquiryText, toMessage, topicLabel, CHAT_TOPICS } from "@/domain/crm/chat-types";
import { displayPhone, mailtoLink, site, whatsappLink } from "@/lib/site";
import { limitsFor } from "@/lib/rate-limit";

const bytes = (...xs: number[]) => new Uint8Array([...xs, ...new Array(32).fill(0)]);
const ascii = (s: string) => new TextEncoder().encode(s);
const zip = (inner: string) => new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...ascii(`....[Content_Types].xml....${inner}document.xml`)]);

describe("D-078 chat files are recognised by their bytes", () => {
  it.each([
    ["JPEG", bytes(0xff, 0xd8, 0xff, 0xe0), "image", "image/jpeg"],
    ["PNG", bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), "image", "image/png"],
    ["WebP", new Uint8Array([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBPVP8 ")]), "image", "image/webp"],
    ["PDF", new Uint8Array([...ascii("%PDF-1.7\n")]), "document", "application/pdf"],
    ["Word", zip("word/"), "document", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    ["Excel", zip("xl/"), "document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
    ["PowerPoint", zip("ppt/"), "document", "application/vnd.openxmlformats-officedocument.presentationml.presentation"],
    ["WebM voice note", bytes(0x1a, 0x45, 0xdf, 0xa3), "voice", "audio/webm"],
    ["Ogg voice note", new Uint8Array([...ascii("OggS"), 0, 2]), "voice", "audio/ogg"],
    ["iPhone voice note", new Uint8Array([0, 0, 0, 0x1c, ...ascii("ftypM4A ")]), "voice", "audio/mp4"],
  ])("%s", (_, b, kind, type) => {
    expect(sniffChatFile(b)).toMatchObject({ kind, type });
  });

  it("refuses anything else, whatever it is called", () => {
    expect(sniffChatFile(ascii("MZ\x90\x00 program"))).toBeNull();
    expect(sniffChatFile(ascii("<html><script>"))).toBeNull();
    expect(sniffChatFile(new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...ascii("plain zip, no office parts")]))).toBeNull();
  });

  it("the bytes must match what the sender said they were sending", () => {
    const pdf = ascii("%PDF-1.7 body");
    expect(checkChatFile(pdf, "document").ok).toBe(true);
    expect(checkChatFile(pdf, "image")).toEqual({ ok: false, message: "That file could not be sent. Send a JPG, PNG or WebP photo." });
    expect(checkChatFile(new Uint8Array(), "image")).toMatchObject({ ok: false });
    const big = new Uint8Array(CHAT_FILE_MAX_BYTES + 1);
    big.set([0xff, 0xd8, 0xff]);
    expect(checkChatFile(big, "image")).toEqual({ ok: false, message: "That file is over 5 MB. Send a smaller copy." });
  });

  it("file names lose folders and unsafe characters and keep the real extension", () => {
    expect(cleanFileName("C:\\Users\\ada\\Brief <final>.exe", "pdf")).toBe("Brief final.pdf");
    expect(cleanFileName("../../etc/passwd", "docx")).toBe("passwd.docx");
    expect(cleanFileName("", "pdf")).toBe("file.pdf");
    expect(cleanFileName(`${"a".repeat(300)}.pdf`, "pdf").length).toBeLessThanOrEqual(120);
  });

  it("sizes and voice note lengths read like WhatsApp", () => {
    expect(formatBytes(900)).toBe("900 B");
    expect(formatBytes(240 * 1024)).toBe("240 KB");
    expect(formatBytes(3.4 * 1024 * 1024)).toBe("3.4 MB");
    expect(formatDuration(7)).toBe("0:07");
    expect(formatDuration(125.4)).toBe("2:05");
  });
});

describe("D-078 contact links", () => {
  const draft = { topic: "crystal-clean", name: "Ada Obi", email: "ada@example.com", phone: "0803 123 4567", message: "Deep clean on Saturday, please." };

  it("the prefilled message carries what the visitor typed, and nothing they left blank", () => {
    expect(enquiryText(draft)).toBe("Hello ThelmaSays, I need help with: Cleaning.\n\nDeep clean on Saturday, please.\n\nName: Ada Obi\nEmail: ada@example.com\nPhone: 0803 123 4567");
    expect(enquiryText({ ...draft, email: "", phone: "", message: "" })).toBe("Hello ThelmaSays, I need help with: Cleaning.\n\nName: Ada Obi");
    expect(enquirySubject(draft)).toBe("Cleaning enquiry from Ada Obi");
    expect(enquirySubject({ ...draft, name: " " })).toBe("Cleaning enquiry");
  });

  it("WhatsApp and email open the business line with the message typed in", () => {
    expect(site.email).toBe("thelmasaysproductions@gmail.com");
    expect(whatsappLink("Hi & welcome")).toBe("https://wa.me/2347069392732?text=Hi%20%26%20welcome");
    expect(whatsappLink("Hello", "+234 803 123 4567")).toBe("https://wa.me/2348031234567?text=Hello");
    expect(mailtoLink("Cleaning enquiry", "Line one\nLine two")).toBe("mailto:thelmasaysproductions@gmail.com?subject=Cleaning%20enquiry&body=Line%20one%0ALine%20two");
    expect(displayPhone("+2347069392732")).toBe("+234 706 939 2732");
  });

  it("every topic has a label, and copy has no em dashes", () => {
    for (const t of CHAT_TOPICS) expect(topicLabel(t.key)).not.toMatch(/—/);
    expect(topicLabel("unknown")).toBe("General question");
  });

  it("database rows become the app's message shape", () => {
    expect(toMessage({ id: "1", sender: "staff", kind: "voice", body: "", file_type: "audio/webm", file_name: "Voice note.webm", file_bytes: 2048, duration: 9, created_at: "2026-12-18T13:00:00Z", author: "Thelma" }))
      .toEqual({ id: "1", sender: "staff", kind: "voice", body: "", fileType: "audio/webm", fileName: "Voice note.webm", fileBytes: 2048, duration: 9, createdAt: "2026-12-18T13:00:00.000Z", author: "Thelma" });
  });

  it("chat sends get their own, roomier rate limit", () => {
    expect(limitsFor("POST", "/api/chat/send", new Headers())).toEqual([
      { scope: "chat:60", max: 30, windowSeconds: 60 },
      { scope: "chat:3600", max: 300, windowSeconds: 3600 },
    ]);
    expect(limitsFor("GET", "/api/chat/thread", new Headers())).toEqual([]);
  });
});
