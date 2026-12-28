import { cn } from "@/lib/cn";

export function Wordmark({ className, tone = "dark" }: { className?: string; tone?: "dark" | "light" }) {
  return (
    <span className={cn("font-display text-[1.5rem] leading-none font-semibold tracking-[-0.045em]", tone === "dark" ? "text-burgundy-700" : "text-white", className)}>
      Thelma<em className={cn("font-display-italic ml-[0.04em] font-normal tracking-normal italic", tone === "dark" ? "text-pink-500" : "text-pink-300")}>Says</em>
    </span>
  );
}
