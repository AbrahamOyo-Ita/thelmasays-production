import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { publishDueArticles } from "@/domain/cms/articles";
import { sweepTickets } from "@/domain/evt/tickets";
import { sweepVendors } from "@/domain/evt/vendors";
import { runCustomerMail } from "@/domain/ntf/customer-mail";
import { runNotificationWorker } from "@/domain/ntf/worker";
import { sweepHerHaven } from "@/domain/ops/herhaven";
import { sweepRegistrations } from "@/domain/ops/training";
import { emailConfigured, sendEmail } from "@/lib/email";
import { alertTech } from "@/lib/alert";
import { cronAuthorised } from "@/lib/cron-auth";
import { databaseConfigured } from "@/lib/db/server";
import { webPushSender } from "@/lib/push";

export const runtime = "nodejs";

/** Every minute: expire training holds and offer freed seats, then route new events and send queued pushes (PRD section 15). Supabase Cron calls this every minute (SUPABASE-SETUP). */
export async function GET(request: Request) {
  if (!cronAuthorised(request)) return NextResponse.json({ error: { code: "UNAUTHENTICATED" } }, { status: 401 });
  if (!databaseConfigured()) return NextResponse.json({ skipped: "no database" });
  try {
    // TRN-002/003 first: expired holds and waitlist offers create events the worker then routes.
    const training = await sweepRegistrations({ sendEmail: emailConfigured() ? sendEmail : async () => {}, origin: process.env.NEXT_PUBLIC_SITE_URL ?? "" })
      .catch(async (e) => (await alertTech("training_sweep", e), null));
    // HHV-004: bill accepted places that missed their billing step; void invoices for withdrawn places.
    const herhaven = await sweepHerHaven({ sendEmail: emailConfigured() ? sendEmail : async () => {}, origin: process.env.NEXT_PUBLIC_SITE_URL ?? "" })
      .catch(async (e) => (await alertTech("herhaven_sweep", e), null));
    // EVT-003/005: expire 10 minute ticket holds (stock returns), then send tickets that became valid.
    const tickets = await sweepTickets({ sendEmail: emailConfigured() ? sendEmail : async () => {}, origin: process.env.NEXT_PUBLIC_SITE_URL ?? "" })
      .catch(async (e) => (await alertTech("ticket_sweep", e), null));
    // EVT-203: release vendor spaces unpaid after 72 hours; bill approvals that missed their billing step.
    const vendors = await sweepVendors({ sendEmail: emailConfigured() ? sendEmail : async () => {}, origin: process.env.NEXT_PUBLIC_SITE_URL ?? "" })
      .catch(async (e) => (await alertTech("vendor_sweep", e), null));
    // WEB-002: publish scheduled articles, then refresh the pages that list them.
    const articles = await publishDueArticles().catch(async (e) => (await alertTech("article_publish", e), [] as string[]));
    if (articles.length) {
      for (const p of ["/", "/insights", "/sitemap.xml", ...articles.map((s) => `/insights/${s}`)]) revalidatePath(p);
    }
    const worker = await runNotificationWorker({ sendPush: webPushSender(), alert: alertTech });
    // D-077: customer emails from committed events (quotes, bookings, refunds, certificates, hiring) and reminders.
    // Without an email provider nothing is claimed, so every email goes out once a provider is connected (48 hour window).
    const customerMail = emailConfigured()
      ? await runCustomerMail({ sendEmail, origin: process.env.NEXT_PUBLIC_SITE_URL ?? "" }).catch(async (e) => (await alertTech("customer_mail", e), null))
      : null;
    return NextResponse.json({ training, herhaven, tickets, vendors, articles: articles.length, worker, customerMail });
  } catch (e) {
    await alertTech("notification_worker", e);
    return NextResponse.json({ error: { code: "INTERNAL", message: "The notification worker failed." } }, { status: 500 });
  }
}
