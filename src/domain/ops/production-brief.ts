import { z } from "@/lib/zod";

export const productionBriefSchema = z.object({
  service: z.string().trim().regex(/^[a-z0-9_-]{2,80}$/),
  summary: z.string().trim().min(10).max(5000),
  deliverables: z.string().trim().min(5).max(5000),
  deadline: z.iso.date(),
  budgetRange: z.string().trim().min(2).max(120),
  referenceLinks: z.array(z.url().startsWith("https://")).max(5),
  name: z.string().trim().min(2).max(120),
  email: z.email(),
  phone: z.string().regex(/^\+[1-9][0-9]{7,14}$/).optional(),
  idempotencyKey: z.uuid(),
}).refine((value) => value.deadline > new Date().toISOString().slice(0, 10),
  { path: ["deadline"], message: "Choose a future deadline." });
export type ProductionBriefInput = z.infer<typeof productionBriefSchema>;
