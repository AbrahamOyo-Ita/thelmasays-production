import { z } from "@/lib/zod";
import { normalizeNgPhone } from "@/lib/phone";

/** Shared by the browser and the server (the server always re-validates). No amounts: prices come from the ticket types. */
export const attendeeSchema = z.object({
  name: z.string().trim().min(2, "Enter a name for each ticket.").max(120, "Keep names under 120 characters."),
  email: z.string().trim().toLowerCase().pipe(z.union([z.literal(""), z.email({ error: "Enter a valid email, or leave it empty." }).max(200)])).optional()
    .transform((e) => e || null),
});

export const orderSchema = z.object({
  eventId: z.uuid({ error: "Choose an event." }),
  buyerName: z.string().trim().min(2, "Enter your full name.").max(120, "Keep your name under 120 characters."),
  email: z.string().trim().toLowerCase().pipe(z.email({ error: "Enter a valid email so we can send your tickets." }).max(200)),
  phone: z.string().trim().max(30).optional().transform((p, ctx) => {
    if (!p) return null;
    const r = normalizeNgPhone(p);
    if (!r.ok) {
      ctx.addIssue({ code: "custom", message: "Enter a Nigerian phone number, like 0803 123 4567." });
      return z.NEVER;
    }
    return r.e164;
  }),
  accessCode: z.string().trim().max(64).optional().transform((c) => c || null),
  promoCode: z.string().trim().max(24).optional().transform((c) => c || null),
  items: z.array(z.object({ ticketTypeId: z.uuid(), attendees: z.array(attendeeSchema).min(1).max(20) })).min(1, "Choose at least one ticket.").max(10),
});
export type OrderInput = z.input<typeof orderSchema>;

export type OrderResponse = { reference: string; status: "reserved" | "awaiting_review" | "confirmed" | "expired" | "cancelled"; payPath: string | null; totalKobo: string; expiresAt: string | null; replay: boolean; demo: boolean };
