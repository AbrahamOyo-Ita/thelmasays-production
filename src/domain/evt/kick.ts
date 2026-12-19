import "server-only";
import { after } from "next/server";
import { alertTech } from "@/lib/alert";
import { databaseConfigured } from "@/lib/db/server";
import { emailConfigured, sendEmail } from "@/lib/email";
import { issueTickets } from "./tickets";

/** After a payment lands, send any tickets that just became valid without waiting for the next cron minute. */
export function kickTickets(): void {
  if (!databaseConfigured()) return;
  try {
    after(async () => {
      await issueTickets({ sendEmail: emailConfigured() ? sendEmail : async () => {}, origin: process.env.NEXT_PUBLIC_SITE_URL ?? "" })
        .catch((e) => alertTech("ticket_issue", e));
    });
  } catch {
    // Outside a request (tests, scripts): cron picks it up.
  }
}
