/** Sprint 0 admin demo data. Every screen that shows it carries a "Demo content" label. Money in kobo. */
import type { Status } from "@/components/ui/labels";

export const demoCollections = {
  todayKobo: 18_500_000n,
  weekKobo: 124_000_000n,
  outstandingKobo: 46_000_000n,
  deltaPct: 12,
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

/** D-032 home dashboard (demo). Counts are plain numbers; money is kobo. */
export const demoKpis = [
  { key: "enquiries", label: "New enquiries", value: 12, deltaPct: 25, href: "/admin/enquiries", icon: "enquiries", tone: "pink" },
  { key: "overdue", label: "Overdue replies", value: 2, deltaPct: -50, href: "/admin/enquiries?overdue=1", icon: "clock", tone: "burgundy" },
  { key: "bookings", label: "Bookings this week", value: 9, deltaPct: 12, href: "/admin/calendar", icon: "calendar", tone: "pink" },
  { key: "outstanding", label: "Outstanding", valueKobo: 46_000_000n, deltaPct: -8, href: "/admin/finance", icon: "wallet", tone: "burgundy" },
] as const;

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Twelve months to December 2026. Collections in kobo; bookings and enquiries as counts. */
export const demoTrend = {
  months,
  collections: [92, 128, 171, 104, 146, 133, 168, 159, 121, 152, 187, 214].map((k) => BigInt(k) * 1_000_000n),
  bookings: [18, 24, 31, 20, 27, 25, 33, 30, 22, 29, 36, 41],
  enquiries: [44, 52, 63, 48, 57, 55, 71, 66, 51, 62, 78, 85],
};

export const demoUnits = [
  { slug: "crystal-clean", name: "Crystal Clean", short: "CC", icon: "broom" },
  { slug: "coaching", name: "Coaching", short: "CO", icon: "compass" },
  { slug: "speaking", name: "Speaking", short: "SP", icon: "mic" },
  { slug: "compere", name: "Compere", short: "CP", icon: "sparkle" },
  { slug: "productions", name: "Productions", short: "PR", icon: "content" },
] as const;
