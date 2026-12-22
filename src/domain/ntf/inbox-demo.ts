import type { InboxPage } from "./inbox";

/** D-033: shown only in preview with nothing connected. Labelled "Demo content" on screen. */
export function demoInbox(now = Date.now()): InboxPage {
  const ago = (m: number) => new Date(now - m * 60_000);
  return {
    unread: 2,
    nextCursor: null,
    units: [{ id: "demo-cc", name: "Crystal Clean" }, { id: "demo-co", name: "Coaching" }],
    items: [
      { id: "demo-1", title: "Transfer receipt to check. Crystal Clean.", body: "Confirm TRF-7K3Q9XM against your bank.", unitName: "Crystal Clean", priority: "high", category: "payment", createdAt: ago(4), readAt: null, openedAt: null, push: "sent" },
      { id: "demo-2", title: "New enquiry. Coaching.", body: "Tap to review CO-4M8PZ.", unitName: "Coaching", priority: "high", category: "enquiry", createdAt: ago(38), readAt: null, openedAt: null, push: "sent" },
      { id: "demo-3", title: "Payment received. Crystal Clean.", body: "Tap to see Finance.", unitName: "Crystal Clean", priority: "normal", category: "payment", createdAt: ago(60 * 9), readAt: ago(60 * 8), openedAt: null, push: "digest" },
      { id: "demo-4", title: "Payment needs attention. Crystal Clean.", body: "Tap to review PAY-7K3Q9X2M.", unitName: "Crystal Clean", priority: "critical", category: "payment", createdAt: ago(60 * 26), readAt: ago(60 * 25), openedAt: ago(60 * 25), push: "sent" },
    ],
  };
}
