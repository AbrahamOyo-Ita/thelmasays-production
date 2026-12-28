"use client";

import Link from "@/components/ui/link";
import { useActionState } from "react";
import { confirmAction, unsubscribeAction, type NewsletterState } from "@/app/(public)/newsletter/actions";
import { Button } from "@/components/ui/button";
import { TrackEvent } from "@/components/analytics";

const MESSAGES: Record<NonNullable<NewsletterState>["done"], { title: string; body: string }> = {
  confirmed: { title: "You are on the list.", body: "The next letter from Thelma comes straight to your inbox. Leave any time from the link in each email." },
  expired: { title: "This link has expired.", body: "Confirm links last 7 days. Sign up again and we will send a fresh one." },
  not_found: { title: "This link does not work.", body: "It may have been replaced by a newer email. Sign up again to get a fresh link." },
  unsubscribed: { title: "You left the list earlier.", body: "Sign up again on the Insights page if you would like the letters back." },
  unsubscribed_now: { title: "You are off the list.", body: "No more letters. If this was a mistake, sign up again on the Insights page." },
  error: { title: "Something went wrong.", body: "We could not finish this just now. Try again in a minute." },
};

export function NewsletterStep({ mode, token }: { mode: "confirm" | "unsubscribe"; token: string }) {
  const [state, action, pending] = useActionState<NewsletterState, FormData>(mode === "confirm" ? confirmAction : unsubscribeAction, null);
  if (state) {
    const m = MESSAGES[state.done];
    return (
      <div role="status" className="rounded-media bg-pink-50 p-8">
        {state.done === "confirmed" && <TrackEvent event="newsletter_confirmed" props={{ source: "email" }} />}
        <p className="text-h3 text-grey-950">{m.title}</p>
        <p className="mt-3 text-grey-700">{m.body}</p>
        <Link href="/insights" className="link-soft mt-6">Read the latest insights</Link>
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col items-start gap-4">
      <input type="hidden" name="t" value={token} />
      <Button type="submit" size="lg" loading={pending} loadingLabel={mode === "confirm" ? "Confirming" : "Unsubscribing"} variant={mode === "confirm" ? "primary" : "secondary"}>
        {mode === "confirm" ? "Confirm my email" : "Unsubscribe me"}
      </Button>
    </form>
  );
}
