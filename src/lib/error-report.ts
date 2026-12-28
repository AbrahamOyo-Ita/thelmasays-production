import { z } from "@/lib/zod";

/** Server-side shape of a browser error report (D-073). The scrubbing helpers live in `error-scrub.ts`. */
export { frames, scrub } from "@/lib/error-scrub";

export const ClientErrorReport = z.object({
  kind: z.enum(["error", "unhandledrejection", "boundary"]),
  name: z.string().max(80),
  message: z.string().max(500),
  frames: z.array(z.string().max(200)).max(5),
  path: z.string().max(200),
  digest: z.string().max(80).optional(),
});
export type ClientErrorReport = z.infer<typeof ClientErrorReport>;
