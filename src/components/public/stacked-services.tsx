import { StackController } from "./stack-controller";
import type { Tint } from "@/content/demo";
import type { BlockOf } from "@/domain/cms/blocks";
import type { MediaMap } from "@/domain/cms/media-types";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { CmsImage, pick } from "./cms/media";
import { VideoPlayer } from "./cms/video-player";

type Service = BlockOf<"personal_services">["items"][number];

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
export function StackedServices({ block, media }: { block: BlockOf<"personal_services">; media: MediaMap }) {
  const stackId = `${block.id}-stack`;
  return (
    <div id={stackId} className="container-x flex flex-col gap-6 pb-[var(--section-y)] md:gap-10">
      {block.items.map((s, i) => (
        <Card key={`${i}-${s.anchor}`} i={i} service={s} media={media} />
      ))}
      <StackController containerId={stackId} />
    </div>
  );
}

function Card({ i, service: s, media }: { i: number; service: Service; media: MediaMap }) {
  const dark = isDark(s.tint);
  const m = pick(media, s.media);
  const anchor = s.anchor.toLowerCase().replace(/[^a-z0-9-]/g, "-");
  return (
    <section
      id={anchor}
      aria-labelledby={`${anchor}-title`}
      className="sticky scroll-mt-24 motion-reduce:static"
      style={{ top: `calc(var(--header-h) + ${i * 28}px)` }}
    >
      <div data-stack-card className={cn("grid origin-top overflow-hidden rounded-media md:min-h-[34rem] md:grid-cols-12", bg[s.tint])}>
        <div className="flex flex-col justify-between gap-10 p-8 md:col-span-7 md:p-14">
          <div className="flex items-center justify-between">
            <span className={cn("tabular font-display text-[1.25rem]", dark ? "text-pink-300" : "text-burgundy-700")}>{String(i + 1).padStart(2, "0")}</span>
            <span className={cn("eyebrow", dark ? "text-pink-100" : "text-grey-700")}>Request a quote</span>
          </div>
          <div>
            <h2 id={`${anchor}-title`} className="text-display">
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
            <ButtonLink href={s.cta.href} variant={dark ? "inverse" : "primary"} size="lg" arrow>
              {s.cta.label}
            </ButtonLink>
          </div>
        </div>
        <div className={cn("relative md:col-span-5", m?.kind === "video" ? "flex items-center p-6 md:p-10" : "hidden md:block")}>
          {m?.kind === "video" ? (
            <VideoPlayer video={m} title={s.name} className="rounded-card" />
          ) : (
            <CmsImage media={m} tint={s.tint} variant={(["arch", "orb", "bands", "arch"] as const)[i % 4] ?? "arch"} sizes="(min-width: 768px) 40vw, 100vw" />
          )}
        </div>
      </div>
    </section>
  );
}
