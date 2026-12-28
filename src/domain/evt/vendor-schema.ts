import { z } from "@/lib/zod";
import { normalizeNgPhone } from "@/lib/phone";
import { VENDOR_CATEGORIES } from "./vendor-categories";

/** Shared by the browser and the server (the server always re-validates). */
export const vendorSchema = z.object({
  eventId: z.uuid({ error: "Choose an event." }),
  contactName: z.string().trim().min(2, "Enter your full name.").max(120),
  email: z.string().trim().toLowerCase().pipe(z.email({ error: "Enter a valid email so we can reply." }).max(200)),
  phone: z.string().trim().max(30).optional().transform((p, ctx) => {
    if (!p) return null;
    const r = normalizeNgPhone(p);
    if (!r.ok) {
      ctx.addIssue({ code: "custom", message: "Enter a Nigerian phone number, like 0803 123 4567." });
      return z.NEVER;
    }
    return r.e164;
  }),
  businessName: z.string().trim().min(2, "Enter your business name.").max(120),
  category: z.enum(VENDOR_CATEGORIES, { error: "Choose what you sell." }),
  products: z.string().trim().min(3, "Tell us what you will sell.").max(1000),
  spaceNeeds: z.string().trim().max(500).default(""),
  needsPower: z.enum(["yes", "no"]).default("no").transform((v) => v === "yes"),
});
