"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "@/lib/zod";
import { getStaffSession } from "@/lib/auth/staff";
import { isRecentAuth, SIGN_IN, withNext } from "@/lib/auth/gate";
import { fromDatabaseError } from "@/lib/db/errors";
import { withTx } from "@/lib/db/server";
import { runRefunds } from "@/domain/fin/payments";
import { getPaymentProvider } from "@/domain/fin/providers";
import { alertTech } from "@/lib/alert";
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
    const refundId = parsed.data.slice("refund:".length);
    const paidWith = await withTx(session.actor, async (tx) => {
      await tx.query("select fin.fn_decide_refund($1, true)", [refundId]);
      const { rows } = await tx.query<{ provider: string }>(
        "select t.provider from fin.refunds r join fin.payment_transactions t on t.id = r.transaction_id where r.id = $1", [refundId]);
      return rows[0]?.provider;
    });
    const provider = getPaymentProvider();
    // Sent right after the answer; the 15 minute job picks up anything that did not go through.
    if (provider && paidWith === provider.name) after(() => runRefunds(provider).then(() => {}, (e) => alertTech("refund_send", e)));
    kickNotifications();
    revalidatePath("/admin");
    return { ok: true, message: paidWith === "bank_transfer" ? "Refund approved. Send the money from your bank app." : "Refund approved. Paystack is sending it now." };
  } catch (error) {
    return { ok: false, message: fromDatabaseError(error).message };
  }
}
