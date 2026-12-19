import "server-only";
import type { StaffSession } from "@/lib/auth/staff";
import { demoToday } from "./today-demo";
import { liveToday } from "./today-live";
import type { TodayData } from "./today-types";

/** Live staff see only real records. Demo appears only where demo is allowed and nothing is connected (D-033). */
export async function getToday(session: Extract<StaffSession, { mode: "demo" | "live" }>): Promise<TodayData> {
  return session.mode === "live" ? liveToday(session.actor) : demoToday();
}
