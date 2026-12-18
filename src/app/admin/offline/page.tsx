import type { Metadata } from "next";
import { OfflineRetry } from "@/components/admin/offline-retry";

export const metadata: Metadata = { title: "Offline" };
export const dynamic = "force-static";

/** ADM-008: branded offline screen. Never shows money figures. */
export default function OfflinePage() {
  return (
    <div className="mx-auto flex min-h-[70svh] max-w-md flex-col items-center justify-center px-6 text-center">
      <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-pink-100 font-display-italic text-2xl text-burgundy-700 italic">
        T
      </span>
      <h1 className="mt-6 font-display text-[2rem] leading-tight">You are offline</h1>
      <p className="mt-3 text-grey-700">Figures are hidden until you reconnect, so you never act on stale money. Your alerts will catch up when the network returns.</p>
      <OfflineRetry />
    </div>
  );
}
