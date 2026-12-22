# Task index

| ID | Title | Sprint | Priority |
| --- | --- | --- | --- |
| [S0-DS](S0-DS.md) ✓ | Design system: tokens, type, motion primitives, core components | Sprint 0 | Must |
| [S0-HOME](S0-HOME.md) ✓ | Public homepage with signature motion | Sprint 0 | Must |
| [S0-ABOUT](S0-ABOUT.md) ✓ | About page | Sprint 0 | Must |
| [S0-HUB](S0-HUB.md) ✓ | Work with Thelma hub | Sprint 0 | Must |
| [S0-CLN-FLOW](S0-CLN-FLOW.md) ✓ | Crystal Clean request flow (front end, mock action) | Sprint 0 | Must |
| [S0-ADMIN](S0-ADMIN.md) ✓ | Admin PWA Today screen with demo data and test push | Sprint 0 | Must |
| [S0-SEO](S0-SEO.md) ✓ | SEO baseline: metadata, OG images, JSON-LD, sitemap, robots | Sprint 0 | Must |
| [SEC-01](SEC-01.md) ✓ | Server secrets never reach the client | Sprint 0 + Week 1 | Must |
| [FND-ID-01](FND-ID-01.md) | Email and password sign-up with verification | Week 1, days 1-2 | Must |
| [FND-ID-02](FND-ID-02.md) | Guest references and signed status links | Week 1, days 1-2 | Must |
| [FND-ID-03](FND-ID-03.md) | Claim guest records after verified sign-up | Week 1, days 1-2 | Must |
| [FND-ID-04](FND-ID-04.md) | Staff invitations with scoped role | Week 1, days 1-2 | Must |
| [FND-ID-05](FND-ID-05.md) | TOTP MFA for privileged staff | Week 1, days 1-2 | Must |
| [FND-ID-06](FND-ID-06.md) | Session lifetimes and re-auth for sensitive actions | Week 1, days 1-2 | Must |
| [FND-ID-07](FND-ID-07.md) | Phone E.164 and email normalisation | Week 1, days 1-2 | Must |
| [FND-AUTH-01](FND-AUTH-01.md) | Access = role permissions x unit assignment | Week 1, days 1-2 | Must |
| [FND-AUTH-02](FND-AUTH-02.md) | Seed 14 roles and permission keys; custom roles | Week 1, days 1-2 | Must |
| [FND-AUTH-03](FND-AUTH-03.md) | Every server action checks permission and unit; RLS mirrors it | Week 1, days 1-2 | Must |
| [FND-AUTH-04](FND-AUTH-04.md) | Sensitive keys never implied | Week 1, days 1-2 | Must |
| [FND-AUTH-05](FND-AUTH-05.md) | Revocation applies on next request | Week 1, days 1-2 | Must |
| [FND-AUTH-06](FND-AUTH-06.md) | Break-glass access | Week 1 (if time) | Should |
| [FND-CRM-01](FND-CRM-01.md) | Every inbound form creates or links a customer and an enquiry | Week 1, days 3-4 | Must |
| [FND-CRM-02](FND-CRM-02.md) | Matching on verified email or phone; merge review queue | Week 1, days 3-4 | Must |
| [FND-CRM-03](FND-CRM-03.md) | Merge keeps history and rewrites FKs in one transaction | Week 1 | Should |
| [FND-CRM-04](FND-CRM-04.md) | Enquiry owner, SLA due time, timeline | Week 1, days 3-4 | Must |
| [FND-CRM-05](FND-CRM-05.md) | Unit-scoped notes | Week 1, days 3-4 | Must |
| [FND-CRM-06](FND-CRM-06.md) | Enquiry state machine | Week 1, days 3-4 | Must |
| [FND-CRM-07](FND-CRM-07.md) | UTM and first-touch capture | Week 1 | Should |
| [FND-AUD-01](FND-AUD-01.md) | Audit the listed actions | Week 1, days 3-4 | Must |
| [FND-AUD-02](FND-AUD-02.md) | Audit rows append-only | Week 1, days 3-4 | Must |
| [FND-AUD-03](FND-AUD-03.md) | Owner filters audit log | Week 1 / Week 2 UI | Must |
| [FND-EVT-01](FND-EVT-01.md) | Transactional outbox | Week 1, days 3-4 | Must |
| [FND-EVT-02](FND-EVT-02.md) | Event payloads contain IDs only | Week 1, days 3-4 | Must |
| [FND-EVT-03](FND-EVT-03.md) | Queue worker drains events | Week 1, days 3-4 | Must |
| [FND-EVT-04](FND-EVT-04.md) | Retry with backoff then dead-letter | Week 1, days 3-4 | Must |
| [FND-EVT-05](FND-EVT-05.md) | Event envelope fields | Week 1, days 3-4 | Must |
| [FND-PAY-01](FND-PAY-01.md) | Billable orders linked by join table | Week 1, day 5 | Must |
| [FND-PAY-02](FND-PAY-02.md) | Invoices with deposits, balances, instalments | Week 1, day 5 | Must |
| [FND-PAY-03](FND-PAY-03.md) | Server-side checkout initialisation | Week 1, day 5 | Must |
| [FND-PAY-04](FND-PAY-04.md) | Webhook signature then Verify Transaction | Week 1, day 5 | Must |
| [FND-PAY-05](FND-PAY-05.md) | Idempotent processing | Week 1, day 5 | Must |
| [FND-PAY-06](FND-PAY-06.md) | Derived payment status | Week 1, day 5 | Must |
| [FND-PAY-07](FND-PAY-07.md) | Mismatches go to the exception queue | Week 1, day 5 | Must |
| [FND-PAY-08](FND-PAY-08.md) | Pending intent sweeper | Week 1, day 5 | Must |
| [FND-PAY-09](FND-PAY-09.md) | Refunds with approval and limits | Week 1 (service), Week 2 (UI) | Must |
| [FND-PAY-10](FND-PAY-10.md) | Offline payments with proof and second approver | Week 1 (if time) | Should |
| [FND-PAY-11](FND-PAY-11.md) | Payment provider interface | Week 1, day 5 | Must |
| [WEB-001](WEB-001.md) | Every public page is built from typed blocks | Week 2 (CMS) | Must |
| [WEB-002](WEB-002.md) | Editorial states with approval | Week 2 (CMS) | Must |
| [WEB-003](WEB-003.md) | Preview at mobile and desktop widths | Week 2 (CMS) | Must |
| [WEB-004](WEB-004.md) | Revisions and restore | Week 2 (CMS) | Must |
| [WEB-007](WEB-007.md) | Page title, description and share image | Week 2 (CMS) | Must |
| [WEB-010](WEB-010.md) | Media library, responsive images, alt text | Week 2 (CMS) | Must |
| [WEB-013](WEB-013.md) | Announcement banner | Week 2 (CMS) | Should |
| [WEB-014](WEB-014.md) | Static pages revalidated on publish | Week 2 (CMS) | Must |
| [WEB-015](WEB-015.md) | Videos: YouTube, TikTok, Facebook, uploads, placements | Week 2 (CMS) | Must |
