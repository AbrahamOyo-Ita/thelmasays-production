import { cn } from "@/lib/cn";
import type { ActionState } from "@/app/admin/(app)/enquiries/actions";

/** Result of a form action, announced politely. Errors say what happened and what to do next. */
export function ActionMessage({ state, className }: { state: ActionState; className?: string }) {
  return (
    <p role="status" aria-live="polite" className={cn("min-h-5 text-small", state?.ok ? "text-success-700" : "text-danger-700", className)}>
      {state?.message}
    </p>
  );
}
