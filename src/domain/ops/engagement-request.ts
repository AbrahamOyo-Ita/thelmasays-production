import { z } from "@/lib/zod";

const text = (max: number) => z.string().trim().min(2).max(max);
export const engagementRequestSchema = z.object({
  unit: z.enum(["compere", "speaking"]),
  organiser: text(120),
  organisation: text(160),
  eventName: text(200),
  eventType: text(120),
  startsAt: z.iso.datetime({ offset: true }),
  endsAt: z.iso.datetime({ offset: true }),
  venue: text(200),
  city: text(120),
  audienceSize: z.number().int().min(1).max(1_000_000),
  budgetRange: text(120),
  recordingPermission: z.boolean(),
  travelRequired: z.boolean(),
  topic: z.string().trim().max(300).optional(),
  audienceProfile: z.string().trim().max(500).optional(),
  name: text(120),
  email: z.email(),
  phone: z.string().regex(/^\+[1-9][0-9]{7,14}$/).optional(),
  idempotencyKey: z.uuid(),
}).superRefine((value, ctx) => {
  if (new Date(value.endsAt).getTime() <= new Date(value.startsAt).getTime()) {
    ctx.addIssue({ code: "custom", path: ["endsAt"], message: "End time must be after the start." });
  }
  if (new Date(value.startsAt).getTime() <= Date.now()) {
    ctx.addIssue({ code: "custom", path: ["startsAt"], message: "Choose a future date." });
  }
  if (value.unit === "speaking" && !value.topic?.trim()) {
    ctx.addIssue({ code: "custom", path: ["topic"], message: "Add the speaking topic." });
  }
  if (value.unit === "speaking" && !value.audienceProfile?.trim()) {
    ctx.addIssue({ code: "custom", path: ["audienceProfile"], message: "Describe the audience." });
  }
});
export type EngagementRequest = z.infer<typeof engagementRequestSchema>;
