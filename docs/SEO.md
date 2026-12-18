# SEO plan

Owner: SEO. Applies to the public site only. Portals, admin, guest links and `/design` are `noindex` and disallowed in robots.

## Principles

- Lead with Thelma's name, then the service, then the place. "Thelma Benson" is the brand query we must own on day one.
- One H1 per page, written for people. The `<title>` carries the keyword; the H1 can stay editorial.
- Local terms for Crystal Clean (Calabar, Cross River and named areas). National terms (Nigeria) for speaking, compere, coaching, recruitment and HerHaven.
- Never publish invented reviews, ratings or prices in structured data (PRD principle 8). No `AggregateRating` until real, consented reviews exist.

## Keyword map

| Page | Primary query | Secondary queries | Title (under 60 chars) | Schema |
| --- | --- | --- | --- | --- |
| `/` | Thelma Benson | ThelmaSays, Thelma Benson Calabar, Thelma Benson speaker | Thelma Benson \| ThelmaSays | Organization, WebSite (SearchAction), Person |
| `/about` | Thelma Benson biography | who is Thelma Benson, Thelma Benson entrepreneur Nigeria | About Thelma Benson \| ThelmaSays | Person, BreadcrumbList |
| `/work-with-thelma` | book Thelma Benson | female keynote speaker Nigeria, event host Calabar, MC for events Calabar, business coach Nigeria | Work with Thelma \| ThelmaSays | Service x4, BreadcrumbList |
| `/work-with-thelma#speaking` (future own page) | Thelma Benson speaker | keynote speaker Nigeria, women in leadership speaker | | Service |
| `/work-with-thelma#compere` (future own page) | Thelma Benson MC | compere Calabar, wedding MC Calabar, event host Nigeria | | Service |
| `/work-with-thelma#coaching` (future own page) | Thelma Benson coaching | business coach Nigeria, career coach Calabar | | Service |
| `/services` | ThelmaSays services | cleaning Calabar, recruitment agency Calabar, training Calabar | Services \| ThelmaSays | BreadcrumbList |
| `/services/crystal-clean` | cleaning services Calabar | house cleaning Calabar, office cleaning Calabar, deep cleaning Calabar, post-construction cleaning Calabar, cleaning company Cross River | Crystal Clean: cleaning services in Calabar \| ThelmaSays | HouseCleaningService (LocalBusiness), BreadcrumbList |
| `/services/crystal-clean/request` | book cleaning Calabar | cleaning quote Calabar | Request a clean \| ThelmaSays | (none) |
| `/herhaven` (R3) | HerHaven | women mentorship programme Nigeria, women leadership programme Calabar | | Organization (sub), Event, FAQPage |
| `/herhaven/conference` (R3) | HerHaven Conference | women conference Calabar, women business conference Nigeria 2027 | | Event |
| `/jobs` (R2) | jobs in Calabar | vacancies Calabar, jobs Cross River, recruitment Calabar | | JobPosting per vacancy |
| `/insights` (Week 2) | Thelma Benson articles | event planning tips Nigeria, hiring checklist Nigeria | | Article per post, BreadcrumbList |
| `/contact` | contact Thelma Benson | ThelmaSays contact | Get in touch \| ThelmaSays | (none) |

When a service gets enough content, split it from the hub into its own URL (for example `/work-with-thelma/speaking`). Moving content keeps the old anchor working and adds a 301 for any old slug (WEB-012).

## Technical checklist (Sprint 0 status)

- [x] Metadata API on every route, title template "Page | ThelmaSays", descriptions under 160 characters (enforced by `pageMetadata`, which throws otherwise)
- [x] Canonical URLs and `hreflang` en-NG plus x-default
- [x] Open Graph and Twitter images from `next/og` in brand style (home, about, work with Thelma, Crystal Clean)
- [x] JSON-LD: Organization, WebSite with SearchAction, Person, Service, HouseCleaningService, BreadcrumbList
- [ ] JSON-LD Event, JobPosting, Article, FAQPage: arrive with their modules
- [x] `sitemap.xml` and `robots.txt` generated; admin, design, api, guest and checkout routes disallowed
- [ ] Sitemap generated from published CMS records (Week 2, WEB-009)
- [ ] 301 on slug change (Week 2, WEB-012)
- [x] Staging sends `X-Robots-Tag: noindex, nofollow` (`STAGING_NOINDEX=1`)
- [ ] Lighthouse CI on every PR with Core Web Vitals budgets (config in `lighthouserc.json`, runs once the GitHub repo exists)
- [ ] Search Console verified for thelmasays.com, sitemap submitted (needs the domain, Q2)
- [ ] The WebSite SearchAction points at `/insights?q=`. Insights search ships in Week 2; until then the target renders the Insights page.

## Local SEO: Crystal Clean

### NAP consistency

Use one exact form everywhere (site footer, LocalBusiness schema, Google Business Profile, Instagram bio, directories):

- Name: Crystal Clean by ThelmaSays
- Address: to be confirmed by Thelma. If there is no walk-in premises, use a service-area business profile and hide the address.
- Phone: one dedicated business line in +234 format. To be confirmed.

Until these are confirmed, the schema carries only city, region and service areas.

### Google Business Profile checklist

- [ ] Create or claim the profile with the Google account that owns thelmasays.com
- [ ] Business name exactly "Crystal Clean by ThelmaSays" (no keywords added)
- [ ] Primary category: House cleaning service. Secondary: Commercial cleaning service, Janitorial service
- [ ] Service-area business: hide the street address and list the areas from the config (D4), starting with Calabar Municipal and Calabar South
- [ ] Hours that match what the booking flow offers (Morning and Afternoon windows)
- [ ] Website link: `https://thelmasays.com/services/crystal-clean?utm_source=google&utm_medium=organic&utm_campaign=gbp`
- [ ] Booking link: `/services/crystal-clean/request` with the same UTM pattern
- [ ] Services list: Residential, Deep clean, Office, Post-construction, with descriptions and no prices until D3 is approved
- [ ] At least 10 real photos of completed jobs (with client consent), no stock
- [ ] Ask every completed customer for a review via the feedback request (CLN-011), never offering anything in return
- [ ] Reply to every review within 48 hours
- [ ] Post monthly updates (before and after, tips) from the Insights articles
- [ ] Verify NAP matches the site footer and schema exactly

### Directories (after GBP)

Bing Places, Apple Business Connect, VConnect, BusinessList Nigeria. Use the same NAP.

## Content requests that unlock rankings

- Approved bio (short and long) for `/about` and the Person schema `description`
- `sameAs` links: Instagram, LinkedIn, YouTube, media mentions (add to `site.social`)
- Real portraits with descriptive filenames and alt text, for example `thelma-benson-keynote-lagos.jpg`
- One case study per service with consent (ENG-007, ENG-106)
