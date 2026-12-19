import type { ArticleView } from "@/domain/cms/articles";

/**
 * Demo content (D-007, D-045): shown only when no database is connected and LIVE_SITE is not set.
 * Written as placeholders by the build team, never attributed to Thelma. Real articles come from /admin/content.
 */
const at = (iso: string) => new Date(iso);

export const demoArticles: ArticleView[] = [
  {
    slug: "brief-a-host",
    title: "How to brief a host so your event runs on time",
    excerpt: "A one-page brief, a named contact and a running order with real times. The three things that keep a programme on schedule.",
    topic: "events",
    author: "Demo content",
    coverUrl: null,
    coverAlt: "",
    publishedAt: at("2026-11-20T09:00:00+01:00"),
    updatedAt: at("2026-11-20T09:00:00+01:00"),
    words: 240,
    seoTitle: "",
    seoDescription: "",
    body: `This is demo content. It shows how an article reads on the site. Real articles are written and published from the dashboard.

## Start with one page

A host needs the order of events, the names they must pronounce and the one person who can make a decision on the day. Put it on one page.

- The running order with real clock times, not durations
- Every name to be announced, with how to say it
- One contact on the day, with a phone number

## Agree the hard stops

Most programmes slip in the first hour. Agree which items can move and which cannot. The host protects the ones that cannot.

> A good brief is short enough to read in the car on the way to the venue.

## After the event

Ask for two notes from the host: what slowed the room down, and what kept it moving. Use them for next time.`,
  },
  {
    slug: "hiring-checklist",
    title: "The hiring checklist we give every employer",
    excerpt: "Before you post a vacancy: the role in one sentence, the salary range, and who decides. Everything else follows from those.",
    topic: "hiring",
    author: "Demo content",
    coverUrl: null,
    coverAlt: "",
    publishedAt: at("2026-11-06T09:00:00+01:00"),
    updatedAt: at("2026-11-06T09:00:00+01:00"),
    words: 210,
    seoTitle: "",
    seoDescription: "",
    body: `This is demo content. It shows how an article reads on the site. Real articles are written and published from the dashboard.

## Write the role in one sentence

If you cannot say what the person will own in one sentence, candidates cannot either.

## Settle the salary range first

A range saves weeks. Candidates who need more say so early, and the ones who stay are the ones you can hire.

1. Agree the range with whoever signs off
2. Decide what is negotiable and what is not
3. Put the range in the brief

## Name who decides

Every interview loop needs one person who can say yes. Name them before the first interview, not after the last.`,
  },
  {
    slug: "deep-clean-covers",
    title: "What a deep clean actually covers",
    excerpt: "Inside cupboards, behind appliances, grout and fittings. What a deep clean includes, what it does not, and how long it takes.",
    topic: "business",
    author: "Demo content",
    coverUrl: null,
    coverAlt: "",
    publishedAt: at("2026-10-23T09:00:00+01:00"),
    updatedAt: at("2026-10-23T09:00:00+01:00"),
    words: 190,
    seoTitle: "",
    seoDescription: "",
    body: `This is demo content. It shows how an article reads on the site. Real articles are written and published from the dashboard.

## What is included

A deep clean reaches the places a regular clean skips.

- Inside cupboards and drawers, once they are empty
- Behind and under movable appliances
- Grout, taps and fittings in kitchens and bathrooms

## What is not

Repairs, painting and anything that needs a specialist. If we see a problem, we tell you and take a photo.

## How long it takes

It depends on the size of the space and how it is used. You get a time estimate with your quote, before anything is booked.`,
  },
];
