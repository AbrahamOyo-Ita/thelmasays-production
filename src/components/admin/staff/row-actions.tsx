"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { removeAccessAction, resendInviteAction, revokeInviteAction, type InviteState } from "@/app/admin/(app)/settings/staff/actions";
import { cn } from "@/lib/cn";

function Result({ state }: { state: InviteState }) {
  return (
    <p role="status" className={cn("text-small", state?.ok ? "text-success-700" : "text-danger-700")}>
      {state?.message}
    </p>
  );
}

export function InviteActions({ id, email }: { id: string; email: string }) {
  const [resent, resend, resending] = useActionState<InviteState, FormData>(resendInviteAction, null);
  const [revoked, revoke, revoking] = useActionState<InviteState, FormData>(revokeInviteAction, null);
  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <div className="flex gap-1">
        <form action={resend}>
          <input type="hidden" name="id" value={id} />
          <Button type="submit" variant="ghost" loading={resending} aria-label={`Send a new link to ${email}`}>
            Resend
          </Button>
        </form>
        <form action={revoke}>
          <input type="hidden" name="id" value={id} />
          <Button type="submit" variant="ghost" loading={revoking} aria-label={`Cancel the invitation for ${email}`}>
            Cancel
          </Button>
        </form>
      </div>
      <Result state={revoked ?? resent} />
    </div>
  );
}

/** Two-step: removing access is immediate (FND-AUTH-05), so it asks first. */
export function RemoveAccess({ id, label }: { id: string; label: string }) {
  const [state, action, pending] = useActionState<InviteState, FormData>(removeAccessAction, null);
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      {confirming ? (
        <form action={action} className="flex flex-wrap items-center gap-1">
          <input type="hidden" name="id" value={id} />
          <span className="text-small text-grey-700">Remove {label}?</span>
          <Button type="submit" variant="destructive" loading={pending}>
            Remove access
          </Button>
          <Button type="button" variant="ghost" onClick={() => setConfirming(false)}>
            Keep
          </Button>
        </form>
      ) : (
        <Button type="button" variant="ghost" onClick={() => setConfirming(true)} aria-label={`Remove access: ${label}`}>
          Remove
        </Button>
      )}
      <Result state={state} />
    </div>
  );
}
