import { afterAll, describe, expect, it } from "vitest";
import { loadAnnouncement, loadPolicy, loadSiteAdmin, loadServiceCards, priceText, publishBlock, publishPolicy, saveAnnouncement, saveBlock, savePolicy, endAnnouncement } from "@/domain/cms/site-content";
import type { UserActor } from "@/lib/auth/actor";
import { adminDb, closeAdmin, createUser, userActor } from "./helpers";

afterAll(async () => {
  // Leave the shared seed rows as they were for other suites.
  await adminDb().query("update cms.site_blocks set draft = '{}', live = null, draft_price_mode = 'quote', draft_price_kobo = null, live_price_mode = 'quote', live_price_kobo = null, price_approved_by = null, price_approved_at = null where key = 'service.coaching'");
  await adminDb().query("update cms.announcements set ended_at = now() where ended_at is null");
  await closeAdmin();
});

const actorOf = (u: { id: string; email: string }): UserActor => ({ ...(userActor(u, "aal1") as Extract<ReturnType<typeof userActor>, { kind: "user" }>), authenticatedAt: Date.now() });

describe("site content (WEB-005, WEB-006, WEB-013)", () => {
  it("a draft price stays private until a publisher approves it", async () => {
    const editor = actorOf(await createUser("content_editor", undefined, "Editor"));
    const publisher = actorOf(await createUser("publisher", undefined, "Publisher"));
    await saveBlock(editor, "service.coaching", { name: "Coaching", line: "One to one coaching.", cta_label: "Book coaching" }, "from", 15_000_000n);
    expect((await loadServiceCards()).find((s) => s.id === "coaching")?.price).toBe("Request a quote");
    await expect(publishBlock(editor, "service.coaching")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await publishBlock(publisher, "service.coaching");
    const card = (await loadServiceCards()).find((s) => s.id === "coaching");
    expect(card).toMatchObject({ price: "From ₦150,000", promise: "One to one coaching.", cta: "Book coaching" });
    expect((await loadSiteAdmin(publisher)).blocks.find((b) => b.key === "service.coaching")?.pending).toBe(false);
    expect(priceText("fixed", 6_000_000n)).toBe("₦60,000");
  });

  it("policies publish as numbered versions and the banner shows one at a time", async () => {
    const publisher = actorOf(await createUser("publisher", undefined, "Publisher"));
    const before = (await loadPolicy("terms"))?.version ?? 0;
    await savePolicy(publisher, "terms", "Terms of use", `## Using this site\n\n${"These terms explain how the site works. ".repeat(8)}${Date.now()}`);
    expect(await publishPolicy(publisher, "terms")).toBe(before + 1);
    expect((await loadPolicy("terms"))?.version).toBe(before + 1);

    const now = Date.now();
    await saveAnnouncement(publisher, { message: "First banner", href: "", label: "", startsAt: new Date(now - 60_000), endsAt: new Date(now + 3_600_000) });
    await saveAnnouncement(publisher, { message: "Tickets are open", href: "/events", label: "See events", startsAt: new Date(now - 60_000), endsAt: new Date(now + 3_600_000) });
    expect(await loadAnnouncement()).toMatchObject({ message: "Tickets are open", linkHref: "/events" });
    const id = (await loadSiteAdmin(publisher)).announcements[0]!.id;
    await endAnnouncement(publisher, id);
    expect(await loadAnnouncement()).toBeNull();
  });
});
