"use client";

import { useActionState, useState } from "react";
import { articleStatusAction, restoreRevisionAction, type ContentState } from "@/app/admin/(app)/content/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import type { ArticleStatus } from "@/domain/cms/topics";
import { cn } from "@/lib/cn";

function Result({ state }: { state: ContentState }) {
  if (!state) return null;
  return <p role="status" className={cn("rounded-card p-3 text-small", state.ok ? "bg-success-50 text-success-700" : "bg-danger-50 text-danger-700")}>{state.message}</p>;
}

type Move = { to: ArticleStatus; label: string; variant: "primary" | "secondary" | "ghost" | "destructive"; publisher: boolean };

/** WEB-002: the moves each state allows. Editors send for review; publishers decide. */
function movesFor(status: ArticleStatus, mineInReview: boolean): Move[] {
  switch (status) {
    case "draft":
      return [
        { to: "in_review", label: "Send for review", variant: "primary", publisher: false },
        { to: "published", label: "Publish now", variant: "secondary", publisher: true },
      ];
    case "in_review":
      return [
        { to: "published", label: "Approve and publish", variant: "primary", publisher: true },
        { to: "draft", label: mineInReview ? "Take back to draft" : "Send back with a note", variant: "secondary", publisher: !mineInReview },
      ];
    case "scheduled":
      return [
        { to: "published", label: "Publish now", variant: "primary", publisher: true },
        { to: "draft", label: "Cancel schedule", variant: "secondary", publisher: true },
      ];
    case "published":
      return [
        { to: "draft", label: "Unpublish to draft", variant: "secondary", publisher: true },
        { to: "archived", label: "Archive", variant: "destructive", publisher: true },
      ];
    case "archived":
      return [{ to: "draft", label: "Restore to draft", variant: "secondary", publisher: true }];
  }
}

export function StatusPanel({ id, status, canPublish, canWrite, mineInReview, ready }: {
  id: string; status: ArticleStatus; canPublish: boolean; canWrite: boolean; mineInReview: boolean; ready: string[];
}) {
  const [state, action, pending] = useActionState<ContentState, FormData>(articleStatusAction, null);
  const [schedule, setSchedule] = useState(false);
  const moves = movesFor(status, mineInReview).filter((m) => (m.publisher ? canPublish : canWrite));
  const canSchedule = canPublish && (status === "draft" || status === "in_review");
  const needsNote = status === "in_review" && !mineInReview;

  return (
    <div className="flex flex-col gap-3">
      {ready.length > 0 && status !== "published" && (
        <div className="rounded-card bg-warning-50 p-3 text-small text-warning-700">
          <p className="font-semibold">Before it can go live</p>
          <ul className="mt-1 list-disc pl-5">{ready.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
      {moves.length === 0 && !canSchedule && <p className="text-small text-grey-500">A publisher reviews this next. You will be able to edit it again if they send it back.</p>}
      <form action={action} className="flex flex-col gap-3">
        <input type="hidden" name="id" value={id} />
        {needsNote && canPublish && (
          <Field id="status-note" label="Note for the writer" optional hint="Sent with the article when you send it back.">
            <Input id="status-note" name="note" maxLength={500} />
          </Field>
        )}
        {moves.map((m) => (
          <Button key={m.to + m.label} type="submit" name="to" value={m.to} variant={m.variant} loading={pending} loadingLabel="Working" className="w-full justify-center">
            {m.label}
          </Button>
        ))}
      </form>
      {canSchedule && (
        <div className="border-t border-grey-200 pt-3">
          {!schedule ? (
            <button type="button" onClick={() => setSchedule(true)} className="min-h-11 text-small font-semibold text-burgundy-700 underline underline-offset-4">Schedule for later</button>
          ) : (
            <form action={action} className="flex flex-col gap-3">
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="to" value="scheduled" />
              <Field id="publish-at" label="Publish on" hint="Lagos time. Goes live within 5 minutes of this time.">
                <Input id="publish-at" name="publishAt" type="datetime-local" required />
              </Field>
              <Button type="submit" variant="secondary" loading={pending} loadingLabel="Scheduling" className="w-full justify-center">Schedule</Button>
            </form>
          )}
        </div>
      )}
      <Result state={state} />
    </div>
  );
}

export function RestoreButton({ revisionId, articleId, slug }: { revisionId: string; articleId: string; slug: string }) {
  const [state, action, pending] = useActionState<ContentState, FormData>(restoreRevisionAction, null);
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="revisionId" value={revisionId} />
      <input type="hidden" name="articleId" value={articleId} />
      <input type="hidden" name="slug" value={slug} />
      <button type="submit" disabled={pending} className="min-h-11 px-2 text-small font-semibold text-burgundy-700 underline underline-offset-4 disabled:opacity-50">
        {pending ? "Restoring" : "Restore"}
      </button>
      {state && !state.ok && <span role="alert" className="text-micro text-danger-700">{state.message}</span>}
    </form>
  );
}
