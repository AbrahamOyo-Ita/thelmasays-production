/**
 * D-033. Demo data exists only so screens can be reviewed before Supabase is connected. A deployment that serves
 * real customers sets LIVE_SITE=1: from then on nothing ever falls back to demo. A missing connection shows a
 * "not connected" error instead of fake numbers.
 */
export function demoAllowed(env: Record<string, string | undefined> = process.env): boolean {
  return env.LIVE_SITE !== "1" && env.LIVE_SITE !== "true";
}
