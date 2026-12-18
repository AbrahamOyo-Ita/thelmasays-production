import { cn } from "@/lib/cn";

export function Wordmark({ className, tone = "dark" }: { className?: string; tone?: "dark" | "light" }) {
  return (
    <span className={cn("font-display text-[1.5rem] leading-none tracking-[-0.02em]", tone === "dark" ? "text-burgundy-700" : "text-white", className)}>
      Thelma<em className={cn("font-display-italic font-light italic", tone === "dark" ? "text-pink-500" : "text-pink-300")}>Says</em>
    </span>
  );
}
