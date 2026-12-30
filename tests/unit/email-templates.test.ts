import { describe, expect, it } from "vitest";
import { emailSamples, sampleTicket } from "@/domain/ntf/emails/samples";
import { site } from "@/lib/site";
import { ticketForGuest, ticketsIssued } from "@/domain/ntf/emails";
import { TICKET_STYLE_COLOURS, TICKET_STYLES, renderEmailHtml, renderEmailText } from "@/lib/email-template";

const origin = "https://thelmasays.com";
const samples = emailSamples(origin);

/** D-077: every email the platform sends, checked against the copy rules and the email-client rules. */
describe("email templates (D-077)", () => {
  it("covers every scenario in the catalogue", () => {
    expect(samples.length).toBeGreaterThanOrEqual(55);
    expect(new Set(samples.map((s) => s.name)).size).toBe(samples.length);
    expect(new Set(samples.map((s) => s.group))).toEqual(new Set(["Requests", "Bookings", "Payments", "Events", "Programmes", "Recruitment", "Account", "Team"]));
  });

  it.each(samples.map((s) => [s.name, s] as const))("%s: subject, html and plain text follow the rules", (_, s) => {
    const m = s.mail;
    expect(m.subject.length).toBeGreaterThan(5);
    expect(m.subject.length).toBeLessThanOrEqual(90);
    expect(m.html).toMatch(/^<!DOCTYPE html>/);
    expect(m.text.length).toBeGreaterThan(40);
    for (const part of [m.subject, m.text, m.html ?? ""]) {
      expect(part, "no em dashes in copy").not.toContain("\u2014");
      expect(part).not.toMatch(/\bundefined\b|\bNaN\b|\[object |\bnull\b(?![-\w])/);
    }
    // Every link in the html is https (or a Supabase template tag in the two sign-in emails), plus the business inbox (D-078).
    for (const [, href] of m.html!.matchAll(/href="([^"]+)"/g)) {
      if (href !== `mailto:${site.email}`) expect(href).toMatch(/^(https:\/\/|\{\{ \.RedirectTo \}\})/);
    }
    // Email clients drop <script>, <form> and inline SVG; none are used.
    expect(m.html).not.toMatch(/<script|<form|<svg/i);
  });

  it("tickets carry a QR image served over https, the ticket link, and the event's own colours", () => {
    for (const style of TICKET_STYLES) {
      const m = ticketsIssued({ to: "a@b.co", name: "Ada Okon", tickets: [sampleTicket(style)], origin, place: null });
      expect(m.html).toContain(`src="${origin}/api/tickets/qr/SampleTicketToken00000.gif"`);
      expect(m.html).toContain(`href="${origin}/t/SampleTicketToken00000"`);
      expect(m.html).toContain(TICKET_STYLE_COLOURS[style].bg);
      expect(m.text).toContain(`${origin}/t/SampleTicketToken00000`);
    }
  });

  it("escapes names on tickets, so an attendee name cannot inject markup", () => {
    const m = ticketForGuest({ to: "a@b.co", ticket: sampleTicket("blush", '<img src=x onerror="alert(1)">'), origin, bookedBy: "<b>Ada</b>" });
    expect(m.html).not.toContain("<img src=x");
    expect(m.html).not.toContain("<b>Ada</b>");
    expect(m.html).toContain("&lt;img src=x");
  });

  it("drops a link that is not http(s) unless the caller trusts it", () => {
    const content = { heading: "Hi", paragraphs: ["Body"], cta: { label: "Go", href: "{{ .ConfirmationURL }}" } };
    expect(renderEmailHtml(content)).not.toContain("{{ .ConfirmationURL }}");
    expect(renderEmailHtml(content, { trustedHrefs: true })).toContain('href="{{ .ConfirmationURL }}"');
    expect(renderEmailText(content)).toContain("Go");
  });
});
