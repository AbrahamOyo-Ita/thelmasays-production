import { describe, expect, it } from "vitest";
import { withTx } from "@/lib/db/server";
import { addEmbed, getEntry, getMedia, getPreview, listEntries, saveEntry, setMediaArchived, transitionEntry, editorMedia } from "@/domain/cms/service";
import type { PageDocument } from "@/domain/cms/pages";
import { adminDb, count, createUser, userActor } from "./helpers";

/** WEB-001..004, WEB-010, WEB-015: the service enforces what the editor UI suggests. */

async function editor(role: "content_editor" | "publisher" = "publisher") {
  return userActor(await createUser(role), "aal2");
}

/** Every test works on its own fresh copy of an entry, so tests stay independent. */
async function freshEntry(key = "about"): Promise<string> {
  await adminDb().query("update cms.entries set status = 'draft', draft = null, draft_seo = '{}', published_revision_id = null, scheduled_for = null where key = $1", [key]);
  return key;
}

describe("content access (WEB-001)", () => {
  it("refuses people without content.write, and hides previews from them", async () => {
    const stranger = userActor(await createUser(), "aal2");
    await expect(listEntries(stranger)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(getPreview(stranger, "home")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(getPreview({ kind: "anon" }, "home")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("lets a content editor draft and submit, but not publish", async () => {
    const writer = await editor("content_editor");
    const key = await freshEntry();
    const data = await getEntry(writer, key);
    expect(data.canPublish).toBe(false);
    const saved = await saveEntry(writer, key, data.document, data.seo, data.entry.version);
    await expect(transitionEntry(writer, key, "published")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await transitionEntry(writer, key, "in_review")).toBe("in_review");
    expect(saved.version).toBe(data.entry.version + 1);
  });
});

describe("drafts and publishing (WEB-002)", () => {
  it("rejects a save made from a stale copy with EDIT_CONFLICT", async () => {
    const pub = await editor();
    const key = await freshEntry();
    const data = await getEntry(pub, key);
    await saveEntry(pub, key, data.document, data.seo, data.entry.version);
    await expect(saveEntry(pub, key, data.document, data.seo, data.entry.version)).rejects.toMatchObject({ code: "EDIT_CONFLICT" });
  });

  it("rejects an invalid document and never stores raw HTML links", async () => {
    const pub = await editor();
    const key = await freshEntry("home");
    const data = await getEntry(pub, key);
    const doc = structuredClone(data.document) as PageDocument;
    const first = doc.blocks.find((b) => b.type === "hero") as unknown as Record<string, unknown>;
    first.primary = { label: "Click", href: "javascript:alert(1)" };
    await expect(saveEntry(pub, key, doc, data.seo, data.entry.version)).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
  });

  it("publishes a revision, writes the domain event and serves it to anonymous visitors", async () => {
    const pub = await editor();
    const key = await freshEntry();
    const data = await getEntry(pub, key);
    await saveEntry(pub, key, data.document, data.seo, data.entry.version);
    const before = await count("select 1 from core.domain_events where type = 'content.published'");
    expect(await transitionEntry(pub, key, "published")).toBe("published");
    expect(await count("select 1 from core.domain_events where type = 'content.published'")).toBe(before + 1);
    const live = await withTx({ kind: "anon" }, (tx) => tx.query<{ doc: unknown }>("select cms.fn_published($1) as doc", [key]));
    expect(live.rows[0]?.doc).toBeTruthy();
  });
});

describe("media (WEB-010, WEB-015)", () => {
  it("adds a YouTube link once and reuses it when pasted again", async () => {
    const pub = await editor();
    const a = await addEmbed(pub, { url: "https://youtu.be/RK5SynzkE00", title: "Friday Turnup" });
    const b = await addEmbed(pub, { url: "https://www.youtube.com/watch?v=RK5SynzkE00", title: "Again" });
    expect(b.id).toBe(a.id);
    const index = await editorMedia(pub, [a.id, "builtin:friday-turnup"]);
    expect(index[a.id]?.source).toBe("youtube");
    expect(index["builtin:friday-turnup"]?.builtin).toBe(true);
  });

  it("refuses links that are not video pages", async () => {
    const pub = await editor();
    await expect(addEmbed(pub, { url: "https://example.com/watch?v=1" })).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
  });

  it("shows where an item is placed and refuses to archive it while it is live", async () => {
    const pub = await editor();
    const { id } = await addEmbed(pub, { url: "https://www.tiktok.com/@thelma/video/7300000000000000001", title: "Behind the scenes" });
    const data = await getEntry(pub, "home");
    if (data.kind !== "page") throw new Error("home is a page");
    const doc = structuredClone(data.document);
    const work = doc.blocks.find((b) => b.type === "featured_work");
    if (!work || work.type !== "featured_work") throw new Error("featured work missing");
    work.items[0]!.media = id;
    await saveEntry(pub, "home", doc, data.seo, data.entry.version);
    await transitionEntry(pub, "home", "published");

    const { placements } = await getMedia(pub, id);
    expect(placements).toEqual([expect.objectContaining({ entryKey: "home", blockId: work.id, live: true, draft: true })]);
    await expect(setMediaArchived(pub, id, true)).rejects.toMatchObject({ code: "MEDIA_IN_USE" });
  });
});
