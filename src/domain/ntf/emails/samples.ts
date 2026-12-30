import type { EmailMessage } from "@/lib/email";
import { AUTH_EMAILS } from "@/lib/auth-email-content";
import { renderEmailHtml, renderEmailText, TICKET_STYLES, type TicketStyle } from "@/lib/email-template";
import * as E from "./index";
import type { TicketFacts } from "./events";

/**
 * D-077: one sample of every email, for the /design/emails preview and the template tests. Sample data only: the names,
 * references and amounts are made up and the preview page says so. Nothing here is sent.
 */

export type EmailSample = { group: string; name: string; when: string; mail: EmailMessage };

const TO = "sample.customer@example.com";
const NAME = "Ada Okon";
const day = (days: number, hour = 10) => {
  const d = new Date(Date.now() + days * 86_400_000);
  return new Date(`${d.toISOString().slice(0, 10)}T${String(hour).padStart(2, "0")}:00:00+01:00`);
};
const SAMPLE_TOKEN = "SampleTicketToken00000";

export function sampleTicket(style: TicketStyle, attendee = NAME): TicketFacts {
  return {
    style, host: "HerHaven", event: "HerHaven Conference", theme: "Build boldly", startsAt: day(30, 9), venue: "Sample venue, Calabar",
    attendee, ticketType: "General admission", reference: "HH-7K3Q9", token: SAMPLE_TOKEN,
  };
}

export function emailSamples(origin: string): EmailSample[] {
  const status = `${origin}/r/CC-7K3Q9?t=sample`;
  const pay = `${origin}/pay/INV-2026-000123?t=sample`;
  const account = `${origin}/account`;
  const vendor = { to: TO, name: NAME, host: "HerHaven", reference: "VN-4T8M2", business: "Ada's Kitchen", event: "HerHaven Conference",
    startsAt: day(30, 9), space: "Stall 12", fee: "₦25,000", payBy: day(3, 18), note: null };
  const cohort = { unit: "Training", programme: "Professional Cleaning Certificate", cohort: "February cohort", startsOn: "2 Feb 2027" };
  const s = (group: string, name: string, when: string, mail: EmailMessage): EmailSample => ({ group, name, when, mail });

  return [
    // Requests
    s("Requests", "Cleaning request received", "A customer sends the cleaning form.", E.cleaningRequestReceived({ to: TO, name: NAME, reference: "CC-7K3Q9", statusUrl: status, outOfArea: false })),
    s("Requests", "Cleaning request, outside the area", "The address is outside the service area.", E.cleaningRequestReceived({ to: TO, name: NAME, reference: "CC-7K3Q9", statusUrl: status, outOfArea: true })),
    s("Requests", "Chat reply", "The team replies in a website chat and the visitor has left the page.", E.chatReply({ to: TO, name: NAME, reference: "MS-7K3Q9", author: "Thelma", preview: "Thank you, Ada. Saturday works. Could you send a photo of the kitchen so we can plan the team?", chatUrl: `${origin}/chat/open?t=sample` })),
    s("Requests", "Speaking request received", "An organiser asks Thelma to speak.", E.engagementRequestReceived({ to: TO, name: NAME, reference: "EN-3M7P2", unit: "speaking", eventName: "Women in Business Summit", statusUrl: status })),
    s("Requests", "Compere request received", "An organiser asks Thelma to host.", E.engagementRequestReceived({ to: TO, name: NAME, reference: "EN-3M7P2", unit: "compere", eventName: "Annual Gala", statusUrl: status })),
    s("Requests", "Production brief received", "A client sends a production brief.", E.productionBriefReceived({ to: TO, name: NAME, reference: "PR-8D2K4", statusUrl: status })),
    s("Requests", "Coaching enquiry received", "A coaching enquiry comes in.", E.coachingEnquiryReceived({ to: TO, name: NAME, reference: "CO-5H9R3", statusUrl: status })),
    s("Requests", "Newsletter confirmation", "Someone subscribes to Thelma's letters.", E.newsletterConfirm({ to: TO, confirmUrl: `${origin}/newsletter/confirm?t=sample`, unsubscribeUrl: `${origin}/newsletter/unsubscribe?t=sample` })),

    // Quotes and bookings
    s("Bookings", "Quote sent", "Staff send a quote.", E.quoteSent({ to: TO, name: NAME, unit: "Crystal Clean", reference: "CC-7K3Q9", version: 1,
      lines: [{ label: "Deep clean, 3 bedroom flat", amount: "₦150,000" }, { label: "Inside oven", detail: "2 × ₦17,500", amount: "₦35,000" }],
      total: "₦185,000", deposit: "₦60,000", expiresAt: day(7, 18), terms: "Deposit secures the date. Balance on completion.", statusUrl: status })),
    s("Bookings", "Deposit due", "The customer accepts the quote.", E.depositDue({ to: TO, name: NAME, unit: "Crystal Clean", reference: "CC-7K3Q9", deposit: "₦60,000", invoiceNumber: "INV-2026-000123", payUrl: pay })),
    s("Bookings", "Booking confirmed", "The deposit is paid.", E.bookingConfirmed({ to: TO, name: NAME, unit: "Crystal Clean", kind: "cleaning", reference: "CC-7K3Q9", startsAt: day(5), place: "12 Sample Street, Calabar", meetingUrl: null, statusUrl: status })),
    s("Bookings", "Coaching session confirmed", "A coaching session is paid.", E.bookingConfirmed({ to: TO, name: NAME, unit: "Coaching", kind: "coaching", reference: "CO-5H9R3", startsAt: day(5, 16), place: null, meetingUrl: "https://meet.example.com/sample", statusUrl: status })),
    s("Bookings", "Reminder, the day before", "24 hours before the booking.", E.bookingReminder({ to: TO, name: NAME, unit: "Crystal Clean", kind: "cleaning", reference: "CC-7K3Q9", startsAt: day(1), hoursBefore: 24, place: "12 Sample Street, Calabar", meetingUrl: null, statusUrl: status })),
    s("Bookings", "Reminder, one hour before", "An hour before a coaching session.", E.bookingReminder({ to: TO, name: NAME, unit: "Coaching", kind: "coaching", reference: "CO-5H9R3", startsAt: day(0, 16), hoursBefore: 1, place: null, meetingUrl: "https://meet.example.com/sample", statusUrl: status })),
    s("Bookings", "Booking rescheduled", "Staff approve a new date.", E.bookingRescheduled({ to: TO, name: NAME, unit: "Crystal Clean", kind: "cleaning", reference: "CC-7K3Q9", startsAt: day(9), statusUrl: status })),
    s("Bookings", "Booking cancelled", "The booking is cancelled.", E.bookingCancelled({ to: TO, name: NAME, unit: "Crystal Clean", kind: "cleaning", reference: "CC-7K3Q9", startsAt: day(5), statusUrl: status })),
    s("Bookings", "Completed, how did we do?", "The job is marked complete.", E.serviceCompleted({ to: TO, name: NAME, unit: "Crystal Clean", kind: "cleaning", reference: "CC-7K3Q9", reviewUrl: `${status}#review` })),

    // Payments
    s("Payments", "Payment received, card", "A card payment succeeds.", E.paymentReceived({ to: TO, name: NAME, amount: "₦60,000", invoiceNumber: "INV-2026-000123", unit: "Crystal Clean", invoiceUrl: pay, method: "card", balance: "₦125,000" })),
    s("Payments", "Payment received, transfer", "Staff confirm a bank transfer.", E.paymentReceived({ to: TO, name: NAME, amount: "₦185,000", invoiceNumber: "INV-2026-000123", unit: "Crystal Clean", invoiceUrl: pay, method: "transfer", paidOn: "18 Dec 2026", balance: null })),
    s("Payments", "Transfer receipt received", "The customer uploads a transfer receipt.", E.transferReceiptReceived({ to: TO, name: NAME, amount: "₦60,000", invoiceNumber: "INV-2026-000123", unit: "Crystal Clean", reference: "BT-9K2M4", invoiceUrl: pay })),
    s("Payments", "Transfer not confirmed", "Staff cannot match the transfer.", E.transferRejected({ to: TO, name: NAME, unit: "Crystal Clean", invoiceNumber: "INV-2026-000123", reason: "The amount on the receipt does not match our bank statement.", invoiceUrl: pay })),
    s("Payments", "Invoice issued", "A production milestone is billed.", E.invoiceIssued({ to: TO, name: NAME, unit: "Productions", invoiceNumber: "INV-2026-000124", amount: "₦250,000", what: "Edit and colour grade (PR-8D2K4)", dueOn: "15 Jan 2027", payUrl: pay })),
    s("Payments", "Refund approved", "A manager approves a refund.", E.refundUpdate({ to: TO, name: NAME, unit: "Crystal Clean", amount: "₦60,000", invoiceNumber: "INV-2026-000123", stage: "approved", invoiceUrl: pay })),
    s("Payments", "Refund sent", "The refund leaves the account.", E.refundUpdate({ to: TO, name: NAME, unit: "Crystal Clean", amount: "₦60,000", invoiceNumber: "INV-2026-000123", stage: "succeeded", invoiceUrl: pay })),

    // Events and tickets
    s("Events", "Tickets held", "A buyer reserves paid tickets.", E.ticketsHeld({ to: TO, name: NAME, host: "HerHaven", event: "HerHaven Conference", startsAt: day(30, 9), reference: "HH-7K3Q9", total: "₦30,000", expiresAt: new Date(Date.now() + 10 * 60_000), payUrl: pay })),
    ...TICKET_STYLES.map((style) => s("Events", `Tickets issued, ${style} style`, `Payment clears. Event style: ${style}.`,
      E.ticketsIssued({ to: TO, name: NAME, tickets: [sampleTicket(style), sampleTicket(style, "Chioma Bassey")], origin, place: "Sample venue, Calabar" }))),
    s("Events", "Ticket for a guest", "The buyer named another attendee.", E.ticketForGuest({ to: TO, ticket: sampleTicket("signature", "Chioma Bassey"), origin, bookedBy: NAME })),
    s("Events", "Ticket passed on", "A ticket is transferred.", E.ticketPassedOn({ to: TO, ticket: sampleTicket("midnight", "Chioma Bassey"), origin })),
    s("Events", "Event reminder", "The day before the event.", E.eventReminder({ to: TO, name: NAME, host: "HerHaven", event: "HerHaven Conference", startsAt: day(1, 9), place: "Sample venue, Calabar", tickets: 2, accountUrl: account })),
    s("Events", "Vendor application received", "A vendor applies for a stall.", E.vendorApplicationReceived({ to: TO, name: NAME, reference: "VN-4T8M2", business: "Ada's Kitchen", event: "HerHaven Conference", host: "HerHaven" })),
    s("Events", "Vendor approved", "Staff approve the vendor.", E.vendorApproved({ ...vendor, payUrl: pay })),
    s("Events", "Vendor confirmed", "The stall fee is paid.", E.vendorConfirmed(vendor)),
    s("Events", "Vendor space assigned", "Staff assign a stall.", E.vendorSpaceAssigned(vendor)),
    s("Events", "Vendor declined", "Staff decline the vendor.", E.vendorDeclined({ ...vendor, note: "All food stalls are taken for this edition." })),
    s("Events", "Vendor space released", "The fee was not paid in time.", E.vendorReleased(vendor)),

    // Programmes
    s("Programmes", "Training place held", "A paid registration is held.", E.registrationUpdate({ to: TO, name: NAME, status: "held", reference: "TR-6P3K8", c: cohort, payUrl: pay, holdUntil: day(2, 18), fee: "₦45,000" })),
    s("Programmes", "Training place offered", "A waitlist place opens.", E.registrationUpdate({ to: TO, name: NAME, status: "offered", reference: "TR-6P3K8", c: cohort, payUrl: pay, holdUntil: day(2, 18), fee: "₦45,000" })),
    s("Programmes", "Training place confirmed", "The fee is paid.", E.registrationUpdate({ to: TO, name: NAME, status: "confirmed", reference: "TR-6P3K8", c: cohort, payUrl: null, holdUntil: null, fee: null })),
    s("Programmes", "Training waitlist", "The cohort is full.", E.registrationUpdate({ to: TO, name: NAME, status: "waitlisted", reference: "TR-6P3K8", c: cohort, payUrl: null, holdUntil: null, fee: null })),
    s("Programmes", "Certificate issued", "A trainee completes the course.", E.certificateIssued({ to: TO, name: NAME, unit: "Training", programme: cohort.programme, number: "TC-7K3Q9-M4P2X", verifyUrl: `${origin}/verify/TC-7K3Q9-M4P2X`, accountUrl: account })),
    s("Programmes", "HerHaven application received", "A woman applies to HerHaven.", E.programmeApplicationReceived({ to: TO, name: NAME, reference: "HH-2M8K4", programme: "HerHaven Fellowship", cohort: "2027 cohort", unit: "HerHaven", accountUrl: account })),
    s("Programmes", "HerHaven accepted", "Staff accept the application.", E.applicationDecision({ to: TO, name: NAME, decision: "accepted", reference: "HH-2M8K4", c: { ...cohort, unit: "HerHaven", programme: "HerHaven Fellowship", cohort: "2027 cohort" }, payUrl: pay })),
    s("Programmes", "HerHaven waitlist", "All places are taken.", E.applicationDecision({ to: TO, name: NAME, decision: "waitlisted", reference: "HH-2M8K4", c: { ...cohort, unit: "HerHaven", programme: "HerHaven Fellowship", cohort: "2027 cohort" }, payUrl: null })),
    s("Programmes", "HerHaven not this time", "Staff decline the application.", E.applicationDecision({ to: TO, name: NAME, decision: "declined", reference: "HH-2M8K4", c: { ...cohort, unit: "HerHaven", programme: "HerHaven Fellowship", cohort: "2027 cohort" }, payUrl: null })),
    s("Programmes", "HerHaven fee due", "The billing step runs later.", E.placeFeeDue({ to: TO, reference: "HH-2M8K4", unit: "HerHaven", payUrl: pay })),

    // Recruitment
    s("Recruitment", "Job application received", "A candidate applies.", E.jobApplicationReceived({ to: TO, name: NAME, reference: "JA-4K8M2", role: "Operations Assistant", accountUrl: account })),
    ...(["shortlisted", "interview", "offer", "placed", "rejected"] as const).map((stage) => s("Recruitment", `Application ${stage}`, `The application moves to ${stage}.`,
      E.applicationStage({ to: TO, name: NAME, reference: "JA-4K8M2", role: "Operations Assistant", stage, interviewAt: stage === "interview" ? day(4, 11) : null, accountUrl: account }))),
    s("Recruitment", "Employer registered", "An employer signs up.", E.employerRegistered({ to: TO, name: NAME, reference: "EM-3P7K2", organisation: "Sample Company Ltd", accountUrl: account })),
    s("Recruitment", "Employer verified", "Staff verify the employer.", E.employerDecision({ to: TO, name: NAME, organisation: "Sample Company Ltd", reference: "EM-3P7K2", verified: true, accountUrl: account })),
    s("Recruitment", "Employer not verified", "Staff cannot verify the employer.", E.employerDecision({ to: TO, name: NAME, organisation: "Sample Company Ltd", reference: "EM-3P7K2", verified: false, accountUrl: account })),

    // Account (sent by Supabase Auth with these designs: scripts/setup-supabase-auth.mjs)
    ...(["confirmation", "recovery"] as const).map((k) => s("Account", k === "confirmation" ? "Confirm your email" : "Reset your password",
      k === "confirmation" ? "Someone creates an account." : "Someone asks for a new password.",
      { to: TO, subject: AUTH_EMAILS[k].subject, text: renderEmailText(AUTH_EMAILS[k].content), html: renderEmailHtml(AUTH_EMAILS[k].content, { trustedHrefs: true, siteUrl: origin }) })),

    // Team
    s("Team", "Staff invitation", "An admin invites a team member.", E.staffInvite({ to: TO, inviter: "Thelma Benson", role: "Unit manager", where: "Crystal Clean", link: `${origin}/admin/invite?t=sample` })),
    s("Team", "Transfer needs review", "A customer uploads a receipt.", E.transferNeedsReview({ to: TO, unit: "Crystal Clean", invoiceNumber: "INV-2026-000123", amount: "₦60,000", reference: "BT-9K2M4", reviewUrl: `${origin}/admin/finance/transfers/sample` })),
    s("Team", "Morning update", "Quiet hours end.", E.morningDigest({ to: TO, origin, rows: [
      { unit_name: "Crystal Clean", title: "New cleaning request CC-7K3Q9" }, { unit_name: "Crystal Clean", title: "Transfer receipt uploaded" },
      { unit_name: "HerHaven", title: "New application HH-2M8K4" },
    ] })),
  ];
}
