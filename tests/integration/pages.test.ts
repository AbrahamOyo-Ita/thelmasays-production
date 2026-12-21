import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { getPage, loadPublicPage, publicPageSlugs, savePage, transitionPage } from "@/domain/cms/pages";
import type { UserActor } from "@/lib/auth/actor";
import { closeAdmin, count, createUser, userActor } from "./helpers";

afterAll(closeAdmin);
const actorOf = (u: { id: string; email: string }): UserActor => ({ ...(userActor(u, "aal1") as Extract<ReturnType<typeof userActor>, { kind: "user" }>), authenticatedAt: Date.now() });
const hero = (title: string) => ({ type: "hero" as const, eyebrow: "", title, intro: "Work with us.", ctaLabel: "Get in touch", ctaHref: "/contact" });

describe("block-built pages (WEB-001)", () => {
  it("draft stays private, publish snapshots, edits wait for the next publish", async () => {
    const editor = actorOf(await createUser("content_editor", undefined, "Editor"));
    const publisher = actorOf(await createUser("publisher", undefined, "Publisher"));
    const slug = `partners-${randomUUID().slice(0, 6)}`;
    const id = await savePage(editor, null, { slug, title: "Partner with us", seoTitle: "", seoDescription: "", blocks: [hero("Partner with us")] });
    expect(await loadPublicPage(slug)).toBeNull();
    await expect(transitionPage(editor, id, "published")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await transitionPage(publisher, id, "published")).toEqual({ slug, version: 1 });
    expect(await count("select 1 from core.domain_events where type = 'cms.page.published' and aggregate_id = $1", [id])).toBe(1);

    await savePage(editor, id, { slug, title: "Partner with Thelma", seoTitle: "", seoDescription: "", blocks: [hero("Changed")] });
    expect((await loadPublicPage(slug))?.blocks[0]).toMatchObject({ type: "hero", title: "Partner with us" });
    expect((await getPage(publisher, id))?.page.pending).toBe(true);
    await transitionPage(publisher, id, "published");
    expect((await loadPublicPage(slug))?.title).toBe("Partner with Thelma");
    expect((await publicPageSlugs()).some((p) => p.slug === slug)).toBe(true);

    await transitionPage(publisher, id, "draft");
    expect(await loadPublicPage(slug)).toBeNull();
  });
});
