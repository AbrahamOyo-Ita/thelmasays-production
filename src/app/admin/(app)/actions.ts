"use server";

import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { getStaffSession } from "@/lib/auth/staff";
import { isRecentAuth, SIGN_IN, withNext } from "@/lib/auth/gate";
import { fromDatabaseError } from "@/lib/db/errors";
import { withTx } from "@/lib/db/server";
import { kickNotifications } from "@/domain/ntf/kick";

export type DecideResult = { ok: true; message: string } | { ok: false; message: string; reauth?: string };

const itemId = z.string().regex(/^refund:[0-9a-f-]{36}$/);

/** Needs you: approve a refund from Today (FND-PAY-09 approval, re-auth within 10 minutes per FND-ID-06). */
export async function decideNeedsYou(id: string): Promise<DecideResult> {
  const parsed = itemId.safeParse(id);
  if (!parsed.success) return { ok: false, message: "This item cannot be approved from here. Open it to review." };
  const session = await getStaffSession();
  if (session.mode !== "live") return { ok: false, message: "Sign in with a staff account to approve." };
  if (!isRecentAuth(session.actor.authenticatedAt, Date.now())) {
    return { ok: false, message: "For your safety, sign in again before approving money.", reauth: withNext(SIGN_IN, "/admin") };
  }
  try {
    await withTx(session.actor, (tx) => tx.query("select fin.fn_decide_refund($1, true)", [parsed.data.slice("refund:".length)]));
    kickNotifications();
    revalidatePath("/admin");
    return { ok: true, message: "Refund approved. It goes to Paystack next." };
  } catch (error) {
    return { ok: false, message: fromDatabaseError(error).message };
  }
}
