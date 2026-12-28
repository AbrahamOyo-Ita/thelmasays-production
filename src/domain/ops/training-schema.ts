import { z } from "@/lib/zod";
import { normalizeNgPhone } from "@/lib/phone";

/** Shared by the browser and the server (the server always re-validates). No amount: the fee comes from the cohort. */
export const registrationSchema = z.object({
  cohortId: z.uuid({ error: "Choose a cohort." }),
  fullName: z.string().trim().min(2, "Enter your full name.").max(120, "Keep your name under 120 characters."),
  email: z.email({ error: "Enter a valid email so we can send your confirmation." }).max(200).transform((e) => e.trim().toLowerCase()),
  phone: z
    .string()
    .trim()
    .max(30)
    .optional()
    .transform((p, ctx) => {
      if (!p) return null;
      const r = normalizeNgPhone(p);
      if (!r.ok) {
        ctx.addIssue({ code: "custom", message: "Enter a Nigerian phone number, like 0803 123 4567." });
        return z.NEVER;
      }
      return r.e164;
    }),
  idempotencyKey: z.uuid(),
});
export type RegistrationInput = z.input<typeof registrationSchema>;

export type RegistrationResult =
  | { ok: true; status: "held" | "offered" | "confirmed" | "waitlisted" | "awaiting_review"; reference: string; payPath: string | null; demo: boolean }
  | { ok: false; message: string; fields: Record<string, string> };
