import { z } from "zod";
import { normalizeNgPhone } from "@/lib/phone";
import { demoServiceAreas } from "@/content/demo";

/** CLN customer flow schema. Shared by the client (step validation) and the server (always re-validates). */
export const CLEANING_SERVICES = [
  { value: "residential", title: "Residential", description: "Regular cleaning for your home, room by room." },
  { value: "deep", title: "Deep clean", description: "Top to bottom, inside cupboards, behind appliances." },
  { value: "office", title: "Office", description: "Workspaces, meeting rooms, kitchens and washrooms." },
  { value: "post_construction", title: "Post-construction", description: "Dust, paint and debris cleared after building work." },
] as const;

export const TIME_WINDOWS = [
  { value: "morning", title: "Morning", description: "8:00 AM to 12:00 PM" },
  { value: "afternoon", title: "Afternoon", description: "12:00 PM to 5:00 PM" },
] as const;

export const PROPERTY_TYPES = ["Apartment or flat", "Duplex or house", "Office", "Shop or commercial", "Other"] as const;

export const AREA_OTHER = "Somewhere else";
export const SERVICE_AREAS = [...demoServiceAreas, AREA_OTHER] as const;

const phone = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const r = normalizeNgPhone(v);
    if (!r.ok) {
      ctx.addIssue({ code: "custom", message: r.reason === "EMPTY" ? "Enter your phone number." : "Enter a Nigerian number like 0803 123 4567." });
      return z.NEVER;
    }
    return r.e164;
  });

function tomorrowLagos(): string {
  const now = new Date(Date.now() + 24 * 3600 * 1000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(now); // YYYY-MM-DD
}

export const stepService = z.object({
  service: z.enum(["residential", "deep", "office", "post_construction"], { error: "Choose the kind of clean you need." }),
});

export const stepSpace = z.object({
  propertyType: z.enum(PROPERTY_TYPES, { error: "Choose your property type." }),
  rooms: z.coerce.number({ error: "Enter the number of rooms." }).int("Use a whole number.").min(1, "Enter at least 1 room.").max(200, "For more than 200 rooms, add the size in the notes."),
  preferredDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.")
    .refine((d) => d >= tomorrowLagos(), "Choose a date from tomorrow onwards."),
  timeWindow: z.enum(["morning", "afternoon"], { error: "Choose morning or afternoon." }),
  area: z.enum(SERVICE_AREAS, { error: "Choose your area." }),
  address: z.string().trim().min(6, "Enter the street address.").max(200),
  landmark: z.string().trim().min(2, "Add a landmark so the team can find you.").max(120),
  accessNotes: z.string().trim().max(500, "Keep access notes under 500 characters.").optional().or(z.literal("")),
  photoCount: z.coerce.number().int().min(0).max(6).default(0),
});

export const stepContact = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(80),
  phone,
  email: z.string().trim().toLowerCase().email("Enter a valid email, or leave it empty.").optional().or(z.literal("")),
  consent: z.literal(true, { error: "Tick the box so we can contact you about this request." }),
});

export const cleaningRequestSchema = stepService
  .and(stepSpace)
  .and(stepContact)
  .and(z.object({ idempotencyKey: z.string().uuid("Missing request key. Reload the page and try again.") }));

export type CleaningRequestInput = z.input<typeof cleaningRequestSchema>;
export type CleaningRequest = z.output<typeof cleaningRequestSchema>;

export const isOutOfArea = (area: string) => area === AREA_OTHER;
