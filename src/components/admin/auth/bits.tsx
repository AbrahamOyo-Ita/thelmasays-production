"use client";

import { useState, type ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { cn } from "@/lib/cn";

export function SubmitButton({ children, className }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" loading={pending} className={cn("w-full", className)}>
      {children}
    </Button>
  );
}

/** Form-level error, announced immediately. */
export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-input bg-danger-50 px-4 py-3 text-small text-danger-700">
      {message}
    </p>
  );
}

export function FormNotice({ message, tone = "success" }: { message?: string; tone?: "success" | "info" }) {
  if (!message) return null;
  return (
    <p role="status" className={cn("rounded-input px-4 py-3 text-small", tone === "success" ? "bg-success-50 text-success-700" : "bg-info-50 text-info-700")}>
      {message}
    </p>
  );
}

/** Password with a show/hide toggle. The toggle names its action and state. */
export function PasswordInput({ id, ...props }: ComponentProps<"input"> & { id: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input id={id} type={shown ? "text" : "password"} className="pr-24" {...props} />
      <button
        type="button"
        onClick={() => setShown((s) => !s)}
        aria-pressed={shown}
        aria-controls={id}
        className="absolute top-1/2 right-2 min-h-10 -translate-y-1/2 rounded-input px-3 text-small font-semibold text-burgundy-700 hover:bg-pink-50"
      >
        {shown ? "Hide" : "Show"}
        <span className="sr-only"> password</span>
      </button>
    </div>
  );
}

export function fieldProps(id: string, error?: string) {
  return error ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {};
}
