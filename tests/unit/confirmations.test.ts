import { describe, expect, it } from "vitest";
import { cleaningRequestReceived, coachingEnquiryReceived, engagementRequestReceived, paymentReceived, productionBriefReceived, sendConfirmation } from "@/domain/ntf/confirmations";
import { brandPlainText, renderEmailHtml } from "@/lib/email-template";

const url = "https://thelmasays.com/r/CC-7K3Q9?t=abc";

describe("customer confirmations (D-071)", () => {
  it("cleaning: reference, private link, no charge before the quote, and the out-of-area note only when it applies", () => {
    const m = cleaningRequestReceived({ to: "ada@example.com", name: "Ada Obi", reference: "CC-7K3Q9", statusUrl: url, outOfArea: false });
    expect(m.to).toBe("ada@example.com");
    expect(m.subject).toContain("CC-7K3Q9");
    expect(m.text).toContain("Thank you, Ada.");
    expect(m.text).toContain(url);
    expect(m.text).toContain("Nothing is booked or charged until you accept the quote.");
    expect(m.text).not.toContain("outside our usual service areas");
    expect(cleaningRequestReceived({ to: "a@b.co", name: "Ada", reference: "CC-7K3Q9", statusUrl: url, outOfArea: true }).text).toContain("outside our usual service areas");
    expect(m.html).toContain(`href="${url.replace("&", "&amp;")}"`);
  });

  it("every message has a subject with its reference, a text part and an html part", () => {
    for (const m of [
      engagementRequestReceived({ to: "a@b.co", name: "Ada", reference: "EN-7K3Q9", unit: "compere", eventName: "Gala Night", statusUrl: url }),
      productionBriefReceived({ to: "a@b.co", name: "Ada", reference: "PR-7K3Q9", statusUrl: url }),
      coachingEnquiryReceived({ to: "a@b.co", name: "Ada", reference: "CO-7K3Q9", statusUrl: url }),
      paymentReceived({ to: "a@b.co", name: "Ada", amount: "₦60,000", invoiceNumber: "INV-2026-000123", unit: "Crystal Clean", invoiceUrl: url }),
    ]) {
      expect(m.subject).toMatch(/EN-|PR-|CO-|INV-/);
      expect(m.text.length).toBeGreaterThan(40);
      expect(m.html).toMatch(/^<!DOCTYPE html>/);
    }
    expect(engagementRequestReceived({ to: "a@b.co", name: "Ada", reference: "EN-1", unit: "compere", eventName: "Gala", statusUrl: url }).text).toContain("to host Gala");
  });

  it("escapes every value, so a name cannot inject markup or a link", () => {
    const html = renderEmailHtml({ heading: "<script>x</script>", paragraphs: ['"><img src=x onerror=alert(1)>'], cta: { label: "Go", href: "javascript:alert(1)" } });
    expect(html).not.toContain("<script>x");
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("javascript:");
  });

  it("brands older plain-text emails and turns a lone link line into the button", () => {
    const html = brandPlainText("Receipt uploaded", "A customer uploaded a receipt.\n\nReview it: https://thelmasays.com/admin/finance/transfers/1");
    expect(html).toContain("A customer uploaded a receipt.");
    expect(html).toContain('href="https://thelmasays.com/admin/finance/transfers/1"');
    expect(html).toContain(">Review it</a>");
  });

  it("a failed send never throws", async () => {
    await expect(sendConfirmation(async () => { throw Object.assign(new Error("down"), { code: "SERVICE_UNAVAILABLE" }); },
      productionBriefReceived({ to: "a@b.co", name: "Ada", reference: "PR-1", statusUrl: url }))).resolves.toBeUndefined();
  });
});
