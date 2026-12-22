"use client";

import { useActionState } from "react";
import { subscribeAction, type SubscribeState } from "@/app/(public)/actions";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { cn } from "@/lib/cn";

/** WEB-011 front end. Sprint 0 action validates only; double opt-in email arrives with Resend in Week 2. */
export function SubscribeForm() {
  const [state, action, pending] = useActionState<SubscribeState, FormData>(subscribeAction, { status: "idle" });
  if (state.status === "success") {
    return (
      <p role="status" className="rounded-card bg-pink-50 p-6 text-grey-950">
        <strong className="font-semibold">Almost there.</strong> Check your inbox and confirm your email to start receiving letters.
      </p>
    );
  }
  return (
    <form action={action} noValidate className="flex flex-col gap-3">
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="subscribe-company">Leave this empty</label>
        <input id="subscribe-company" name="company" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <label htmlFor="subscribe-email" className="sr-only">
          Email address
        </label>
        <input
          id="subscribe-email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="you@example.com"
          required
          aria-invalid={state.status === "error" || undefined}
          aria-describedby="subscribe-note"
          className={cn(inputClass, "min-h-14 flex-1")}
        />
        <Button type="submit" size="lg" loading={pending} loadingLabel="Subscribing">
          Send me letters
        </Button>
      </div>
      <p id="subscribe-note" className={cn("text-small", state.status === "error" ? "text-danger-700" : "text-grey-500")} aria-live="polite">
        {state.status === "error"
          ? state.message
          : "We use your email only to send these letters. You will confirm by email first. See our privacy notice."}
      </p>
    </form>
  );
}
