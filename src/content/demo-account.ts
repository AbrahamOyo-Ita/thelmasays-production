import type { Portal } from "@/domain/crm/portal";
import type { InboxItem } from "@/domain/ntf/inbox";

/** D-033: preview of the customer portal before Supabase is connected. Labelled "Demo content" on screen. Amounts are placeholders. */
export const demoPortal: Portal = {
  name: "Demo customer",
  enquiries: [
    { reference: "CC-DEMO1", unit: "Crystal Clean", service: "office", status: "quoted", createdAt: "2026-12-14T09:30:00Z" },
    { reference: "CO-DEMO2", unit: "Coaching", service: "one_to_one", status: "new", createdAt: "2026-12-17T15:10:00Z" },
  ],
  registrations: [
    {
      reference: "TR-DEMO3", status: "held", holdExpiresAt: new Date(Date.now() + 20 * 60_000).toISOString(), cohort: "Demo cohort", programme: "Demo programme title",
      startsOn: "2027-01-16", endsOn: "2027-02-20", location: "Calabar", invoiceId: "00000000-0000-4000-8000-00000000a001", certificate: null,
    },
  ],
  applications: [
    { reference: "HH-DEMO4", status: "under_review", programme: "Demo mentorship programme", kind: "mentorship", cohort: "Demo cohort", startsOn: "2027-03-01", paid: null, createdAt: "2026-12-16T12:00:00Z" },
  ],
  invoices: [
    {
      id: "00000000-0000-4000-8000-00000000a001", number: "INV-2026-DEMO01", unit: "Training", description: "Demo cohort seat", totalKobo: "6000000",
      outstandingKobo: "6000000", paymentStatus: "unpaid", issuedAt: "2026-12-18T10:00:00Z",
    },
    {
      id: "00000000-0000-4000-8000-00000000a002", number: "INV-2026-DEMO02", unit: "Crystal Clean", description: "Demo deep clean deposit", totalKobo: "3000000",
      outstandingKobo: "0", paymentStatus: "paid", issuedAt: "2026-12-02T10:00:00Z",
    },
  ],
};

export const demoCustomerInbox: InboxItem[] = [
  {
    id: "00000000-0000-4000-8000-00000000b001", title: "New invoice. Training.", body: "Open your payment link to pay.", unitName: "Training", priority: "normal",
    category: "payment", createdAt: new Date("2026-12-18T10:00:00Z"), readAt: null, openedAt: null, push: "inbox",
  },
  {
    id: "00000000-0000-4000-8000-00000000b002", title: "Payment approved. Crystal Clean.", body: "We confirmed your transfer PAY-DEMO.", unitName: "Crystal Clean",
    priority: "high", category: "payment", createdAt: new Date("2026-12-03T08:15:00Z"), readAt: new Date("2026-12-03T09:00:00Z"), openedAt: null, push: "inbox",
  },
];
