"use client";

import { useActionState, useId } from "react";
import { subscribeAction, type SubscribeState } from "@/app/(public)/actions";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field-styles";
import { cn } from "@/lib/cn";
import { TrackEvent } from "@/components/analytics";

/** The field is a full pill like its button (D-068). Inputs elsewhere keep the 6 px form radius. */
const pillInput = inputClass.replace("rounded-input", "rounded-pill").replace("px-4", "px-6");

/**
 * WEB-011 newsletter sign-up (double opt-in). `inline` sets the button inside the field, for the footer.
 * Ids come from useId, so the home page section and the footer can both carry the form.
 */
export function SubscribeForm({ variant = "stacked" }: { variant?: "stacked" | "inline" }) {
  const [state, action, pending] = useActionState<SubscribeState, FormData>(subscribeAction, { status: "idle" });
  const id = useId();
  const emailId = `${id}-email`;
  const noteId = `${id}-note`;
  const trapId = `${id}-company`;
  if (state.status === "success") {
    return (
      <p role="status" className="rounded-media bg-pink-50 p-6 text-grey-950">
        <TrackEvent event="form_submitted" props={{ form_id: "newsletter", unit: "newsletter" }} />
        <strong className="font-semibold">Almost there.</strong> Check your inbox and confirm your email to start receiving letters.
      </p>
    );
  }
  const inline = variant === "inline";
  return (
    <form action={action} noValidate data-track-form="newsletter" data-unit="newsletter" className="flex flex-col gap-3">
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor={trapId}>Leave this empty</label>
        <input id={trapId} name="company" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <label htmlFor={emailId} className="sr-only">
        Email address
      </label>
      {inline ? (
        <div className="flex items-center gap-2 rounded-pill bg-white p-1.5 ring-1 ring-grey-200 transition-shadow duration-[200ms] focus-within:ring-2 focus-within:ring-burgundy-700">
          <input
            id={emailId}
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="Email address"
            required
            aria-invalid={state.status === "error" || undefined}
            aria-describedby={noteId}
            className="min-h-11 min-w-0 flex-1 rounded-pill bg-transparent px-4 text-ui text-grey-950 placeholder:text-grey-500 focus-visible:outline-none"
          />
          <Button type="submit" loading={pending} loadingLabel="Subscribing" arrow>
            Subscribe
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id={emailId}
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="you@example.com"
            required
            aria-invalid={state.status === "error" || undefined}
            aria-describedby={noteId}
            className={cn(pillInput, "min-h-14 flex-1")}
          />
          <Button type="submit" size="lg" loading={pending} loadingLabel="Subscribing">
            Send me letters
          </Button>
        </div>
      )}
      <p id={noteId} className={cn("text-small", state.status === "error" ? "text-danger-700" : "text-grey-500")} aria-live="polite">
        {state.status === "error"
          ? state.message
          : inline
            ? "One useful email a month. You confirm by email first."
            : "We use your email only to send these letters. You will confirm by email first. See our privacy notice."}
      </p>
    </form>
  );
}
