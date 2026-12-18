"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { transitionEnquiry, type ActionState } from "@/app/admin/(app)/enquiries/actions";
import { ENQUIRY_TRANSITIONS, needsReason, TRANSITION_ACTION_LABEL, type EnquiryStatus } from "@/domain/crm/enquiry-status";
import { ActionMessage } from "./action-message";

const PRIMARY: EnquiryStatus[] = ["in_progress", "quoted", "won", "new"];

export function StatusActions({ id, status }: { id: string; status: EnquiryStatus }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(transitionEnquiry, null);
  const [asking, setAsking] = useState<EnquiryStatus | null>(null);
  const options = ENQUIRY_TRANSITIONS[status];

  // A successful move changes the status: close the reason step (render-phase reset, no effect needed).
  const [seenAt, setSeenAt] = useState<number | undefined>(undefined);
  if (state?.ok && state.at !== seenAt) {
    setSeenAt(state.at);
    setAsking(null);
  }

  if (options.length === 0) {
    return <p className="text-small text-grey-700">Won enquiries are closed. The business record carries on from here.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      {asking ? (
        <form action={action} className="flex flex-col gap-3">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="to" value={asking} />
          <label htmlFor="status-reason" className="text-small font-semibold">
            {status === "lost" || status === "spam" ? "Why are you reopening it?" : "What is the reason?"}
          </label>
          <Textarea id="status-reason" name="reason" required maxLength={500} autoFocus className="min-h-24" placeholder={asking === "lost" ? "For example: chose another provider" : ""} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant={asking === "lost" || asking === "spam" ? "destructive" : "primary"} loading={pending}>
              {TRANSITION_ACTION_LABEL[asking]}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setAsking(null)} disabled={pending}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-2">
          {options.map((to) =>
            needsReason(status, to) ? (
              <Button key={to} type="button" variant={PRIMARY.includes(to) ? "secondary" : "ghost"} className="justify-start" onClick={() => setAsking(to)}>
                {TRANSITION_ACTION_LABEL[to]}
              </Button>
            ) : (
              <form key={to} action={action}>
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="to" value={to} />
                <Button type="submit" variant={to === options.find((o) => PRIMARY.includes(o)) ? "primary" : "secondary"} loading={pending} className="w-full justify-start">
                  {TRANSITION_ACTION_LABEL[to]}
                </Button>
              </form>
            ),
          )}
        </div>
      )}
      <ActionMessage state={state} />
    </div>
  );
}
