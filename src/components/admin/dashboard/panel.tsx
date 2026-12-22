import { cn } from "@/lib/cn";
import { AdminIcon, type IconName } from "../icons";

/** D-032 primitives shared by every dashboard screen. */
export function Panel({ className, children, ...rest }: React.HTMLAttributes<HTMLElement> & { as?: "section" | "div" }) {
  return (
    <section className={cn("rounded-panel bg-white p-5 shadow-panel md:p-6", className)} {...rest}>
      {children}
    </section>
  );
}

export function PanelTitle({ id, children, sub, action }: { id?: string; children: React.ReactNode; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 id={id} className="font-sans text-base font-semibold text-grey-950">
          {children}
        </h2>
        {sub && <p className="mt-0.5 text-micro text-grey-500">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function IconChip({ icon, tone = "pink", className }: { icon: IconName; tone?: "pink" | "burgundy" | "dark"; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full",
        tone === "pink" && "bg-pink-100 text-burgundy-700",
        tone === "burgundy" && "bg-burgundy-700 text-white",
        tone === "dark" && "bg-grey-950 text-pink-300",
        className,
      )}
    >
      <AdminIcon name={icon} size={18} />
    </span>
  );
}

/** Delta chip: arrow plus signed percent. Colour is never the only cue. */
export function Delta({ pct, goodWhenDown = false, className }: { pct: number; goodWhenDown?: boolean; className?: string }) {
  const up = pct >= 0;
  const good = goodWhenDown ? !up : up;
  return (
    <span
      className={cn(
        "tabular inline-flex items-center gap-0.5 rounded-pill px-1.5 py-0.5 text-[0.6875rem] font-semibold",
        good ? "bg-success-50 text-success-700" : "bg-danger-50 text-danger-700",
        className,
      )}
    >
      <AdminIcon name={up ? "arrowUp" : "arrowDown"} size={11} />
      {up ? "+" : "−"}
      {Math.abs(pct)}%<span className="sr-only"> on last period</span>
    </span>
  );
}
