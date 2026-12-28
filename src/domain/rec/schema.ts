import { z } from "@/lib/zod";
import { normalizeNgPhone } from "@/lib/phone";

/** Shared by the public forms and their route handlers. */
const phone = z.string().trim().max(20).optional().transform((v, ctx) => {
  if (!v) return null;
  const p = normalizeNgPhone(v);
  if (!p.ok) { ctx.addIssue({ code: "custom", message: "Enter a phone number, like 0803 123 4567." }); return z.NEVER; }
  return p.e164;
});
const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email, like you@example.com.")).pipe(z.string().max(200));

export const CONSENT_VERSION = "2026-12";

export const applySchema = z.object({
  vacancyId: z.uuid(),
  fullName: z.string().trim().min(2, "Enter your full name.").max(120),
  email,
  phone,
  location: z.string().trim().max(120).default(""),
  coverNote: z.string().trim().max(3000, "Keep your note under 3,000 characters.").default(""),
  consent: z.literal("yes", { error: "Agree to how we use your details to apply." }),
});

export const employerSchema = z.object({
  organisation: z.string().trim().min(2, "Enter your organisation's name.").max(160),
  contactName: z.string().trim().min(2, "Enter your name.").max(120),
  email,
  phone,
  industry: z.string().trim().max(80).default(""),
  location: z.string().trim().max(120).default(""),
  cacNumber: z.string().trim().max(20).regex(/^[A-Za-z0-9 -]*$/, "Use letters and numbers only.").default(""),
});
