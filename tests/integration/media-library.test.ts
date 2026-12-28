import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { addVideoLink, featuredVideos, mediaUsage, publicMedia, setFeatured, setMediaArchived } from "@/domain/cms/media-library";
import { getPage, savePage, transitionPage } from "@/domain/cms/pages";
import type { UserActor } from "@/lib/auth/actor";
import { closeAdmin, createUser, userActor } from "./helpers";

afterAll(closeAdmin);
const actorOf = (u: { id: string; email: string }): UserActor => ({ ...(userActor(u, "aal1") as Extract<ReturnType<typeof userActor>, { kind: "user" }>), authenticatedAt: Date.now() });

describe("media library and page privacy (WEB-003, WEB-010, WEB-015)", () => {
  it("keeps drafts private, renders ready media, and protects live placements", async () => {
    const editor = actorOf(await createUser("content_editor", undefined, "Media editor"));
    const publisher = actorOf(await createUser("publisher", undefined, "Media publisher"));
    const unrelated = actorOf(await createUser("unit_manager", "crystal-clean", "Other staff"));
    const id = await addVideoLink(editor, { url: "https://www.youtube.com/watch?v=RK5SynzkE00", title: "Friday Turnup" });
    expect((await publicMedia(id))?.title).toBe("Friday Turnup");
    await expect(addVideoLink(unrelated, { url: "https://www.youtube.com/watch?v=RK5SynzkE00", title: "No" })).rejects.toMatchObject({ code: "FORBIDDEN" });

    const slug = `media-${randomUUID().slice(0, 7)}`;
    const pageId = await savePage(editor, null, { slug, title: "Video page", seoTitle: "", seoDescription: "",
      blocks: [{ type: "video", mediaId: id, title: "" }] });
    expect(await getPage(unrelated, pageId)).toBeNull();
    expect((await mediaUsage(editor, id))[0]).toMatchObject({ slug, draft: true, live: false });

    await transitionPage(publisher, pageId, "published");
    await expect(setMediaArchived(editor, id, true)).rejects.toMatchObject({ code: "MEDIA_IN_USE" });
    await setFeatured(publisher, id, true);
    expect((await featuredVideos()).some((v) => v.externalId === "RK5SynzkE00")).toBe(true);
    await transitionPage(publisher, pageId, "draft");
    await setFeatured(publisher, id, false);
    await setMediaArchived(editor, id, true);
    expect(await publicMedia(id)).toBeNull();
  });
});
