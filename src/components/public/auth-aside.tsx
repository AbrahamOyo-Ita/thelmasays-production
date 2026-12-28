import { PortraitSlot } from "./art";

/**
 * Brand side of every sign-in screen (desktop): layered burgundy light, Thelma's portrait in the brand arch,
 * then the promise. The form side stays calm and single-task.
 */
export function AuthAside({ top, children }: { top: React.ReactNode; children: React.ReactNode }) {
  return (
    <aside className="on-dark relative hidden overflow-hidden bg-burgundy-900 p-12 text-white lg:flex lg:flex-col">
      <div aria-hidden="true" className="pointer-events-none absolute -top-40 -left-24 size-[30rem] rounded-full bg-burgundy-700/50 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-32 top-1/3 size-[28rem] rounded-full bg-pink-500/15 blur-3xl" />
      <div className="relative">{top}</div>

      <div className="relative flex flex-1 items-center justify-center py-10">
        <div className="auth-arch relative h-[min(46vh,26rem)] aspect-[4/5]">
          <div aria-hidden="true" className="absolute inset-0 translate-x-4 translate-y-4 rounded-t-pill rounded-b-media border border-pink-300/35" />
          <div className="hero-arch-frame relative h-full overflow-hidden rounded-t-pill rounded-b-media shadow-overlay">
            <PortraitSlot name="hero" alt="Thelma Benson" tint="wine" variant="arch" focus="50% 18%" sizes="26rem" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-t from-burgundy-900/40 via-transparent to-transparent" />
          </div>
          <span aria-hidden="true" className="hero-arch-dot absolute -top-2 right-[12%] size-6 rounded-full bg-pink-300" />
        </div>
      </div>

      <div className="relative">{children}</div>
    </aside>
  );
}
