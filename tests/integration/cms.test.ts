import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import {
  confirmSubscription, getArticle, getPublicArticle, listArticles, listPublicArticles, publishDueArticles, redirectFor, restoreRevision, saveArticle, subscribe, transitionArticle, unsubscribe,
  type ArticleInput,
} from "@/domain/cms/articles";
import type { UserActor } from "@/lib/auth/actor";
import type { EmailMessage } from "@/lib/email";
import { adminDb, closeAdmin, count, createUser, userActor } from "./helpers";

afterAll(closeAdmin);

const actorOf = (u: { id: string; email: string }): UserActor => ({ ...(userActor(u, "aal1") as Extract<ReturnType<typeof userActor>, { kind: "user" }>), authenticatedAt: Date.now() });
const draft = (slug: string): ArticleInput => ({
  title: "Hiring your first manager", slug, excerpt: "What to look for when you hire your first manager.", body: "Hiring well is the job. ".repeat(12),
  topic: "hiring", author: "Thelma Benson", coverPath: `articles/${randomUUID()}.webp`, coverAlt: "A desk with notes", seoTitle: "", seoDescription: "",
});

describe("articles (WEB-002..004, WEB-012)", () => {
  it("editor drafts and sends for review; publisher publishes; public reads it", async () => {
    const editor = actorOf(await createUser("content_editor", undefined, "Editor"));
    const publisher = actorOf(await createUser("publisher", undefined, "Publisher"));
    const slug = `first-manager-${randomUUID().slice(0, 6)}`;
    const id = await saveArticle(editor, null, draft(slug));
    expect(await getPublicArticle(slug)).toBeNull();
    await expect(transitionArticle(editor, id, "published", null, null)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await transitionArticle(editor, id, "in_review", null, null);
    expect((await listArticles(publisher)).articles.find((a) => a.id === id)?.status).toBe("in_review");
    expect(await count("select 1 from core.domain_events where type = 'cms.article.in_review' and aggregate_id = $1", [id])).toBe(1);

    await transitionArticle(publisher, id, "published", null, null);
    const pub = await getPublicArticle(slug);
    expect(pub).toMatchObject({ title: "Hiring your first manager", topic: "hiring" });
    expect(pub?.coverUrl).toMatch(/^\/api\/media\/articles\//);
    expect((await listPublicArticles({ topic: "hiring" })).some((a) => a.slug === slug)).toBe(true);

    // A live slug change leaves a redirect; restoring revision 1 brings the old text back.
    await saveArticle(publisher, id, { ...draft(`${slug}-v2`), title: "Hiring a first manager" });
    expect(await redirectFor(`/insights/${slug}`)).toBe(`/insights/${slug}-v2`);
    const detail = (await getArticle(publisher, id))!.article;
    expect(detail.revisions.map((r) => r.number)).toEqual([2, 1]);
    await restoreRevision(publisher, detail.revisions[1]!.id);
    expect((await getPublicArticle(slug))?.title).toBe("Hiring your first manager");
  });

  it("schedules and the cron publishes when due", async () => {
    const publisher = actorOf(await createUser("publisher", undefined, "Publisher"));
    const slug = `scheduled-${randomUUID().slice(0, 6)}`;
    const id = await saveArticle(publisher, null, draft(slug));
    await transitionArticle(publisher, id, "scheduled", new Date(Date.now() + 3_600_000), null);
    expect(await publishDueArticles()).not.toContain(slug);
    await adminDb().query("update cms.articles set publish_at = now() - interval '1 minute' where id = $1", [id]);
    expect(await publishDueArticles()).toContain(slug);
    expect(await getPublicArticle(slug)).not.toBeNull();
  });

  it("other staff cannot see drafts", async () => {
    const editor = actorOf(await createUser("content_editor", undefined, "Editor"));
    const other = actorOf(await createUser("unit_manager", "crystal-clean", "Other"));
    const id = await saveArticle(editor, null, draft(`private-${randomUUID().slice(0, 6)}`));
    expect((await listArticles(other)).rights.write).toBe(false);
    expect(await getArticle(other, id)).toBeNull();
  });
});

describe("newsletter (WEB-011)", () => {
  it("double opt-in with the policy version, no second email once confirmed, unsubscribe", async () => {
    const sent: EmailMessage[] = [];
    const deps = { sendEmail: async (m: EmailMessage) => void sent.push(m), origin: "https://staging.example.test" };
    const email = `reader-${randomUUID().slice(0, 6)}@example.test`;
    await subscribe(email, "insights", deps);
    expect(sent).toHaveLength(1);
    const token = /confirm\?t=([A-Za-z0-9_-]+)/.exec(sent[0]!.text)![1]!;
    expect(await confirmSubscription(token)).toBe("confirmed");
    expect((await adminDb().query("select status, policy_version from cms.subscribers where email = $1", [email])).rows[0]).toEqual({ status: "confirmed", policy_version: "2026-12" });
    await subscribe(email.toUpperCase(), "insights", deps);
    expect(sent).toHaveLength(1);
    expect(await unsubscribe(token)).toBe(true);
    expect(await confirmSubscription("x".repeat(30))).toBe("not_found");
  });
});
