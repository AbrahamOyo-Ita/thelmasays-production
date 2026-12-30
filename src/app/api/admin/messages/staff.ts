import "server-only";
import { getStaffSession } from "@/lib/auth/staff";
import type { UserActor } from "@/lib/auth/actor";
import { DomainError } from "@/lib/db/errors";
import { chatMode } from "@/domain/crm/messages";

/** The signed-in team member for the Messages API. Null actor means the labelled preview (no database, D-007). */
export async function staffForMessages(): Promise<{ actor: UserActor | null; name: string }> {
  const s = await getStaffSession();
  if (s.mode === "live") return { actor: s.actor, name: s.name };
  if (s.mode === "demo" && chatMode() === "demo") return { actor: null, name: "Thelma" };
  if (s.mode === "unavailable") throw new DomainError("SERVICE_UNAVAILABLE", s.reason);
  throw new DomainError("UNAUTHENTICATED", "Sign in with a staff account first.");
}
