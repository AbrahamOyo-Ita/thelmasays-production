import { StackController } from "./stack-controller";
import { personalServices as defaults, type Tint } from "@/content/demo";

type Service = (typeof defaults)[number] & { price: string };
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { AbstractArt } from "./abstract-art";

const bg: Record<Tint, string> = {
  pink: "bg-pink-100 text-grey-950",
  burgundy: "on-dark bg-burgundy-900 text-white",
  porcelain: "bg-porcelain text-grey-950 shadow-[inset_0_0_0_1px_var(--color-grey-200)]",
  blush: "bg-pink-50 text-grey-950",
  wine: "on-dark bg-burgundy-700 text-white",
  rose: "bg-pink-300 text-grey-950",
};
const isDark = (t: Tint) => t === "burgundy" || t === "wine";

/** Services stack and slide over each other on scroll (CSS sticky + a tiny scale controller). A plain list under reduced motion. */
export function StackedServices({ services = defaults.map((s) => ({ ...s, price: "Request a quote" })) }: { services?: Service[] }) {
  return (
    <div id="service-stack" className="container-x flex flex-col gap-6 pb-[var(--section-y)] md:gap-10">
      {services.map((s, i) => (
        <Card key={s.id} i={i} service={s} />
      ))}
      <StackController containerId="service-stack" />
    </div>
  );
}

function Card({ i, service: s }: { i: number; service: Service }) {
  const dark = isDark(s.tint);
  return (
    <section
      id={s.id}
      aria-labelledby={`${s.id}-title`}
      className="sticky scroll-mt-24 motion-reduce:static"
      style={{ top: `calc(var(--header-h) + ${i * 28}px)` }}
    >
      <div data-stack-card className={cn("grid origin-top overflow-hidden rounded-media md:min-h-[34rem] md:grid-cols-12", bg[s.tint])}>
        <div className="flex flex-col justify-between gap-10 px-[var(--panel-pad-x)] py-10 md:col-span-7 md:py-14">
          {/* WEB-006: an approved price, or "Request a quote" until one is approved. */}
          {s.price ? (
            <span className={cn("tabular w-fit rounded-pill border px-3 py-1 text-small font-semibold", dark ? "border-white/20 text-pink-100" : "border-burgundy-700/20 text-burgundy-700")}>{s.price}</span>
          ) : (
            <span aria-hidden="true" />
          )}
          <div>
            <h2 id={`${s.id}-title`} className="text-display">
              {s.name}
            </h2>
            <p className={cn("mt-5 max-w-[32ch] text-lead", dark ? "text-pink-100" : "text-grey-700")}>{s.promise}</p>
            <ul className={cn("mt-8 space-y-2 border-t pt-6", dark ? "border-white/15" : "border-grey-300/60")}>
              {s.points.map((p) => (
                <li key={p} className="flex items-start gap-3">
                  <span aria-hidden="true" className={cn("mt-2.5 size-1.5 shrink-0 rotate-45", dark ? "bg-pink-300" : "bg-pink-500")} />
                  {p}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <ButtonLink href={s.id === "coaching" ? "/services/coaching" :
              s.id === "speaking" || s.id === "compere" || s.id === "productions" ? `/work-with-thelma/${s.id}` : `/contact?need=${s.id}`}
              variant={dark ? "inverse" : "primary"} size="lg" arrow>
              {s.cta}
            </ButtonLink>
          </div>
        </div>
        <div className="relative hidden md:col-span-5 md:block">
          <AbstractArt tint={s.tint} variant={(["arch", "orb", "bands", "arch"] as const)[i] ?? "arch"} />
        </div>
      </div>
    </section>
  );
}
