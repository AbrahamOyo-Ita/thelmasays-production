/** Sprint 0 admin demo data. Every screen that shows it carries a "Demo content" label. Money in kobo. */
import type { Status } from "@/components/ui/labels";

export const demoCollections = {
  todayKobo: 18_500_000n,
  weekKobo: 124_000_000n,
  outstandingKobo: 46_000_000n,
  deltaPct: 12,
  /** Verified per day, last 7 days ending today. Sums to weekKobo. */
  days: [
    { label: "Sat", kobo: 14_000_000n },
    { label: "Sun", kobo: 9_500_000n },
    { label: "Mon", kobo: 21_000_000n },
    { label: "Tue", kobo: 16_500_000n },
    { label: "Wed", kobo: 24_000_000n },
    { label: "Thu", kobo: 20_500_000n },
    { label: "Today", kobo: 18_500_000n },
  ],
};

export type NeedsYouItem = {
  id: string;
  kind: string;
  unit: string;
  title: string;
  amountKobo?: bigint;
  status: { tone: Status; label: string };
  approvable: boolean;
  effect: string;
};

export const demoNeedsYou: NeedsYouItem[] = [
  { id: "n1", kind: "Refund approval", unit: "Crystal Clean", title: "CC-7K3Q9 · cancelled within policy", amountKobo: 3_000_000n, status: { tone: "warning", label: "Refund pending" }, approvable: true, effect: "₦30,000 goes back to the customer's card in 3 to 5 working days." },
  { id: "n2", kind: "High-value quote", unit: "Speaking", title: "EN-4MZ8R · corporate keynote, Lagos", amountKobo: 250_000_000n, status: { tone: "info", label: "Quote draft" }, approvable: true, effect: "The quote is sent to the organiser and is valid for 7 days." },
  { id: "n3", kind: "Calendar conflict", unit: "Compere", title: "EN-9QW2T overlaps a coaching block on 22 Dec", status: { tone: "danger", label: "Conflict" }, approvable: false, effect: "" },
  { id: "n4", kind: "Payment exception", unit: "Coaching", title: "PAY-7K3Q9X2M · amount does not match invoice", amountKobo: 600_000n, status: { tone: "danger", label: "Exception" }, approvable: false, effect: "" },
];

export const demoNextUp = [
  { time: "10:00 AM", title: "Coaching session", meta: "Virtual · CO-H7P2K", unit: "Coaching" },
  { time: "1:30 PM", title: "Office deep clean", meta: "Marian Road, Calabar · CC-2XR8M", unit: "Crystal Clean" },
  { time: "6:00 PM", title: "Gala dinner, compere", meta: "Transcorp Metropolitan · EN-5TB3N", unit: "Compere" },
];

export const demoActivity: { at: string; text: string; unit: string; tone: Status }[] = [
  { at: "9:42 AM", text: "Deposit verified for CC-2XR8M", unit: "Crystal Clean", tone: "success" },
  { at: "9:15 AM", text: "New enquiry EN-4MZ8R", unit: "Speaking", tone: "info" },
  { at: "8:58 AM", text: "Quote accepted for CC-9PL4D", unit: "Crystal Clean", tone: "success" },
  { at: "8:30 AM", text: "Coaching slot held, 15 minutes", unit: "Coaching", tone: "neutral" },
  { at: "Yesterday", text: "Staff assigned to CC-2XR8M", unit: "Crystal Clean", tone: "neutral" },
  { at: "Yesterday", text: "Refund requested for CC-7K3Q9", unit: "Crystal Clean", tone: "warning" },
  { at: "Yesterday", text: "Brief received PR-8VN2C", unit: "Productions", tone: "info" },
  { at: "Yesterday", text: "Payment exception PAY-7K3Q9X2M", unit: "Coaching", tone: "danger" },
  { at: "16 Dec", text: "Booking completed CC-3HJ7Q", unit: "Crystal Clean", tone: "success" },
  { at: "16 Dec", text: "Tentative hold placed EN-9QW2T", unit: "Compere", tone: "neutral" },
];
