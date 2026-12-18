# ThelmaSays Business: Product Requirements Document

Dec 18, 2026 · @Abraham Oyo-Ita

## 0. Document control

This PRD turns the ThelmaSays.com Master Blueprint v1.0 into build-ready requirements. Engineering, design and QA can start Release 1 from it today. Open business decisions are tracked in section 25 and do not block R1 build work.

| Field | Value |
| --- | --- |
| Product | ThelmaSays Business (public site, customer portals, admin PWA) |
| Client and owner | Thelma Benson |
| Market | Nigeria. Currency NGN. Timezone Africa/Lagos |
| Source | ThelmaSays.com Master Product Architecture and Development Blueprint v1.0 |
| PRD version | 1.0 (build-ready draft) |
| Approvers | Thelma Benson (business), Tech lead (architecture), Design lead (UX) |

### How to read this PRD

- Sections 1 to 6 explain why we build and for whom. Product, design and the client read these.
- Sections 7 to 15 define what we build per module. Every requirement has an ID.
- Sections 16 to 23 define how it must behave: states, data, APIs, security, design system, quality.
- Sections 24 to 26 define delivery, risk and open decisions.

### Requirement ID scheme

| Prefix | Area | Example |
| --- | --- | --- |
| FND | Platform foundation | FND-PAY-04 |
| CLN | Crystal Clean | CLN-012 |
| COA | Coaching and calendar | COA-007 |
| ENG | Compere, speaking, productions | ENG-005 |
| REC | Recruitment Academy | REC-021 |
| TRN | Training | TRN-004 |
| HHV | HerHaven programmes | HHV-003 |
| EVT | Conference, tickets, vendors | EVT-015 |
| WEB | Public site and CMS | WEB-010 |
| ADM | Admin dashboard and PWA | ADM-009 |
| NTF | Notifications | NTF-006 |
| NFR | Non-functional | NFR-PERF-02 |

Priority uses MoSCoW. Must means the release cannot ship without it. Should means it ships unless cut by an explicit decision. Could means it ships if time allows. Won’t means out of scope for this release.

## 1. Executive summary

We will build one owned platform that lets Thelma run nine business areas from her phone. It replaces DMs, manual payment checks and scattered spreadsheets with structured records, verified payments and push alerts. We ship in less than a month: a 4-week AI-assisted build in three weekly-gated releases, with the first paying customer flow live at the end of week 2.

### Product thesis

Thelma’s businesses already have demand. They leak value at three points: enquiry capture, payment confirmation and follow-up. Each leak happens because the work lives in Instagram and WhatsApp threads. A shared operating layer fixes all three leaks for every business at once. Individual business features sit on top of that layer.

### What we ship

| Surface | Who uses it | Core job |
| --- | --- | --- |
| Public website | Visitors, prospects | Discover Thelma and her services, then act: book, enquire, apply, buy |
| Customer portals | Clients, candidates, employers | Track bookings, payments, applications and tickets without messaging staff |
| Admin web app | Thelma, managers, staff | Run operations across all units with scoped access |
| Admin PWA | Thelma first, then managers | Get alerted, decide and act in under 60 seconds from a phone |

### Five decisions that shape everything

1. Shared foundation first. Identity, CRM, permissions, billing, payments, events and notifications ship before any business module beyond Crystal Clean.
2. The admin PWA is a primary product. It ships in R1 on real Android and iPhone devices, not at the end.
3. Payment state is derived, never typed. Only server-verified gateway transactions move money states.
4. Business units are configuration. A new unit is data plus a workflow template, not new code, unless its operating model is new.
5. Quotation-first until prices are approved. Every service can run without published prices, so missing commercial data never blocks launch.

### Release plan at a glance

| Release | Target | Scope |
| --- | --- | --- |
| R1 Operate | End of week 2 | Public site and CMS, foundation, admin PWA with push, Crystal Clean, Coaching, Compere and Speaking, Productions enquiries |
| R2 Hire | End of week 3 | Recruitment Academy (employers, candidates, ATS), Training registrations |
| R3 Gather | End of week 4 | HerHaven programmes, Conference ticketing, vendors, QR check-in, reporting, hardening |

The 4-week plan assumes one senior full-stack engineer working with AI coding agents, client decisions returned within 48 hours, and strict scope. Three things sit outside build speed: Paystack live merchant approval, Thelma’s content and a lawyer’s review of policies. Start all three on day 1. Section 24 shows the day-by-day plan.

## 2. Problem, goals and success metrics

Success means Thelma confirms every payment and answers every enquiry from one app, without opening Instagram or a bank app. We measure it with six outcome metrics and four guardrails.

### Problems we are solving

| # | Problem today | Cost to the business | Fix in product |
| --- | --- | --- | --- |
| P1 | Enquiries arrive in DMs, WhatsApp and email | Lost leads, slow replies, no history | Every form creates a CRM enquiry with an owner and SLA timer |
| P2 | Payments confirmed by screenshot or bank alert | Fraud risk, manual checks, missed balances | Gateway checkout plus server verification and derived payment status |
| P3 | Bookings coordinated by chat | Double bookings, missed jobs | Structured booking records, shared calendar, assignments |
| P4 | Recruitment CVs scattered across inboxes | Slow shortlisting, privacy exposure | Candidate profiles, private storage, pipeline per vacancy |
| P5 | Thelma learns about activity late | Slow decisions, lost deals | Event-driven push alerts with deep links |
| P6 | Audience lives on rented platforms | Reach can vanish overnight | Owned CRM, consented subscriber list, own domain |

### Outcome metrics

We have no baseline today. The first 30 days after each module launch set the baseline. Targets below are the first-quarter goal against that baseline.

| Metric | Definition | Target after 90 days |
| --- | --- | --- |
| Enquiry capture rate | Website enquiries logged in CRM divided by all enquiries the team reports | 90% or more |
| Median first response time | First staff reply minus submission time, business hours | Under 2 hours |
| Verified payment share | Payments verified by gateway divided by all payments recorded | 95% or more |
| Manual reconciliation time | Staff minutes per week spent matching payments | Down 70% from baseline |
| Booking conversion | Confirmed bookings divided by eligible requests | Up 20% from baseline |
| Owned audience | Consented subscribers plus customer accounts | 1,000 by end of R2 |

### Guardrail metrics

These must not get worse while we chase the outcomes above.

| Guardrail | Threshold |
| --- | --- |
| Duplicate financial allocations | Zero, always |
| Double-booked confirmed appointments | Zero, always |
| Unauthorised access to private records found in QA or audit | Zero, always |
| Push alerts per day to the owner at default settings | 25 or fewer, the rest go to inbox or digest |

## 3. Scope and release slicing

The blueprint sized the full scope at 111 to 167 developer-days. A one-month AI-assisted build fits only if we keep every Could and Later item out and reuse one shared engine per pattern: one booking engine, one quotation engine, one programme engine. We release weekly so each week ends with working software.

### Release scope

| Capability | R1 Operate | R2 Hire | R3 Gather | Later |
| --- | --- | --- | --- | --- |
| Public site, CMS, SEO | Must |  |  | Visual page builder |
| Auth, profiles, guest references | Must |  |  | Passwordless |
| CRM, enquiries, tasks | Must |  |  | Segmentation |
| Roles, permissions, audit log | Must |  |  | Multi-step approvals |
| Billing, Paystack, refunds, reconciliation | Must |  |  | Flutterwave, multiple merchants |
| Event outbox, notifications, email | Must |  |  | SMS, WhatsApp API |
| Admin PWA with Web Push | Must |  |  | Offline actions |
| Crystal Clean | Must |  |  | Recurring contracts, dispatch optimisation |
| Coaching with paid slots | Must |  |  | Private client workspace |
| Compere and Speaking | Must |  |  | Automated proposals |
| Productions enquiries and quotes | Must |  | Project milestones | Full project management |
| Recruitment employers, candidates, ATS |  | Must |  | AI-assisted matching |
| Training registrations and certificates |  | Must |  | LMS |
| HerHaven programmes and applications |  |  | Must | Member directory, forums |
| Conference tickets, vendors, QR check-in |  |  | Must | Offline multi-device check-in |
| Executive and unit reports | Basic | Recruitment | Events, full finance | Forecasting |

The database and permission model cover all nine units from R1. Later modules add tables and screens. They do not reshape the foundation.

### Explicit non-goals

- A SaaS product for other businesses. We build for Thelma’s operations only.
- A public CV marketplace. Employers see only candidates shared with them.
- A learning management system with lessons or quizzes.
- A social network, forum or member messaging for HerHaven.
- Native iOS or Android apps. The PWA covers the need until a proven gap appears.
- Automated rejection of candidates by AI score.
- Accounting revenue recognition. We report cash collections. An accountant defines revenue.
- Unofficial WhatsApp automation.

### Assumptions

- One legal entity and one Paystack merchant account for R1. Section 25 tracks this.
- Thelma owns all production accounts: domain, Vercel, Supabase, Paystack, Resend.
- Owner devices for PWA testing: one Android phone and one iPhone on iOS 16.4 or later.

## 4. Personas and jobs to be done

We design for eight primary personas. Thelma is the anchor persona. Every admin screen must pass the test: can she act on it in under 60 seconds on a mid-range Android phone over 3G.

| Persona | Context | Job to be done | Design implication |
| --- | --- | --- | --- |
| Thelma, owner | On the move between events, phone first, interrupted often | When money or a big request arrives, I want to see it and decide fast, so nothing waits on me | Push with deep link, one-tap approve, today view, no dense tables on mobile |
| Ops manager | Desk and phone, runs Crystal Clean and bookings | When a request lands, I want to quote, schedule and assign without chasing anyone | Kanban and list views, bulk assign, calendar conflicts shown inline |
| Finance officer | Desk, spreadsheets today | When money moves, I want every naira matched to an invoice, so books close cleanly | Exception queue, reconciliation view, CSV export |
| Recruiter | Desk, high volume CVs | When applications pile up, I want to screen and shortlist quickly and share safely | Pipeline board, keyboard shortcuts, CV preview, share with expiry |
| Cleaning staff | Phone only, low data, may share devices | When I am assigned, I want the address, time and instructions, then mark done | Minimal job view, large tap targets, photo upload, no other customer data |
| Customer | Comes from Instagram link on phone | When I want a service, I want to request it and pay safely without DMs | Guest flow, 3 steps max, bank transfer and card, clear status page |
| Candidate | Phone first, may lack a laptop | When I find a job, I want to apply once and track status | Reusable profile, CV upload from phone, status timeline |
| Employer | Desk, HR or founder | When I need staff, I want vetted candidates without managing a job board | Request form, shared shortlist, interview scheduling |

### Nigerian context we design for

- Mobile traffic dominates. Design mobile first for 360 px width.
- Data costs matter. Public pages under 1 MB on first load. Admin pages under 500 KB after shell cache.
- Bank transfer is a primary payment method, not a fallback. Paystack Pay with Transfer is shown first or second.
- Phone numbers are the main identity. Accept 080..., +234 80... and 234 80... and store E.164.
- WhatsApp is the expected reply channel. Every confirmation page offers a click-to-chat link with the reference prefilled.
- Power and network drops happen. Forms keep drafts locally and retry safely with idempotency keys.

## 5. Product and design principles

These ten rules settle arguments during build. When a requirement conflicts with one, the principle wins unless the owner signs off on an exception.

| # | Principle | What it means in practice |
| --- | --- | --- |
| 1 | One person, one record | A customer who books cleaning and buys a ticket is one CRM record. Units see only their own private data. |
| 2 | Records, not messages | Every customer action creates a typed record with a status and owner. A form that only sends an email fails review. |
| 3 | The server decides | Status changes, prices, payments and permissions are enforced on the server and in Postgres. The UI only reflects them. |
| 4 | Money is derived | Payment status comes from verified, allocated transactions. No editable is\_paid field exists. |
| 5 | Two statuses, never one | Operational status and payment status are separate fields and separate badges. |
| 6 | Phone first for the owner | Admin flows are designed at 360 px first, then expanded for desktop. |
| 7 | Calm by default | Push only what needs a decision. Everything else goes to inbox or a digest. |
| 8 | Nothing invented | No placeholder prices, fees, qualifications or testimonials reach production. Missing data shows a quotation path. |
| 9 | Configure before code | Units, services, pipeline stages, ticket types and notification rules are data. |
| 10 | Boring tech, strong invariants | One Next.js app, one Postgres database. Constraints and transactions protect money and capacity. |

### Design principles for the UI

- Status is always a label plus colour, never colour alone.
- Every list has a useful empty state with one next action.
- Every destructive or money action uses a confirm dialog that restates the object, the amount and the effect.
- Every record page shows a timeline of who did what and when.
- Show NGN with the naira sign and thousands separators: ₦185,000. Store kobo integers.
- Show dates as 18 Dec 2026 and times as 2:00 PM, in Africa/Lagos time.
- Copy is short, direct and in second person. Errors say what happened and what to do next.

## 6. Information architecture and navigation

The public site leads with Thelma, then routes visitors by intent: hire, book, join or learn. Nine units in a top bar would overwhelm a phone screen, so units sit under four intent groups.

### Public primary navigation

| Nav item | Contains | Primary CTA |
| --- | --- | --- |
| About | Biography, career, media, press kit | Work with Thelma |
| Work with Thelma | Speaking, Compere, Coaching, Productions | Book or request a quote |
| Services | Crystal Clean, Recruitment for employers, Training | Request cleaning, Hire talent |
| HerHaven | Programmes, membership, mentorship, Conference | Join or register |
| Jobs | Published vacancies | Apply |
| Insights | Articles and resources | Subscribe |

A persistent header button reads Get in touch. It opens a routed contact form that asks one question first: what do you need help with.

### Public routes

All blueprint routes stand. These are added or changed.

| Route | Change | Reason |
| --- | --- | --- |
| /work-with-thelma | Added | Hub page for the four personal services |
| /r/\[reference\] | Added | Short guest status link that fits in SMS and WhatsApp |
| /checkout/\[reference\] | Kept, token required | Reference alone must not expose an order |
| /herhaven/conference | Added | Stable URL that always points to the next edition |
| /unsubscribe/\[token\] | Added | One-click marketing opt-out |

### Portal routes

Customer, candidate and employer portals share one login. After sign-in, a user with several roles sees a role switcher. Default landing follows the most recent activity.

### Admin routes

| Group | Route | Screens |
| --- | --- | --- |
| Home | /admin | Today view, needs attention, collections |
| Inbox | /admin/inbox | Notifications, filters by unit and priority |
| CRM | /admin/customers, /admin/enquiries | Lists, profile, merge review |
| Operations | /admin/\[unit\]/... | Unit modules: cleaning, coaching, engagements, productions, recruitment, training, herhaven, events |
| Calendar | /admin/calendar | Thelma’s shared calendar and staff schedules |
| Finance | /admin/finance/... | Transactions, invoices, refunds, reconciliation, exceptions |
| Content | /admin/content/... | Pages, services, articles, portfolio, media, testimonials |
| Settings | /admin/settings/... | Units, staff, roles, notification preferences, devices, audit log |

### Admin mobile tab bar

Home, Inbox, Calendar, Finance, More. The blueprint had Business as a tab. We replace it with Calendar because Thelma’s day runs on her schedule, and unit modules sit one tap away under More and inside every notification deep link.

## 7. Platform foundation requirements

The foundation is R1’s critical path. All modules depend on these seven services. Each must pass its acceptance criteria before any unit module merges to main.

### 7.1 Identity and accounts

| ID | Requirement | Priority |
| --- | --- | --- |
| FND-ID-01 | Users sign up with email and password. Email verification is required before portal access. | Must |
| FND-ID-02 | Guests complete enquiries, cleaning requests, ticket purchases and vendor applications without an account. Each gets a reference like CC-7K3Q9 and a signed status link valid for 90 days. | Must |
| FND-ID-03 | A guest who later signs up with the same verified email can claim past records. Claiming requires email verification, never a name match. | Must |
| FND-ID-04 | Staff join only by invitation. Invites expire after 72 hours and carry a scoped role. | Must |
| FND-ID-05 | Owner and any staff with finance, staff or private-record permissions must use TOTP MFA. | Must |
| FND-ID-06 | Sessions expire after 30 days on customer devices and 12 hours idle on admin. Sensitive actions require re-auth within 10 minutes. | Must |
| FND-ID-07 | Phone numbers are normalised to E.164 (+234...). Emails are lowercased and trimmed. | Must |

### 7.2 CRM and enquiries

| ID | Requirement | Priority |
| --- | --- | --- |
| FND-CRM-01 | Every inbound form creates or links a customer and creates an enquiry with unit, service, source and status. | Must |
| FND-CRM-02 | Matching uses verified email or verified phone only. Possible duplicates go to a merge review queue. | Must |
| FND-CRM-03 | Merge keeps all history, rewrites foreign keys in one transaction and writes an audit entry. | Should |
| FND-CRM-04 | Each enquiry has an owner, a due time from the unit SLA and a timeline of notes and messages. | Must |
| FND-CRM-05 | Notes are scoped to a business unit. A note written in Coaching is invisible to Crystal Clean staff. | Must |
| FND-CRM-06 | Enquiries move New, In progress, Quoted, Won, Lost or Spam. Won converts to the unit record. | Must |
| FND-CRM-07 | Capture UTM source and first-touch channel on every enquiry. | Should |

### 7.3 Roles and permissions

| ID | Requirement | Priority |
| --- | --- | --- |
| FND-AUTH-01 | Access = role permissions x business-unit assignment. A staff member can hold different roles in different units. | Must |
| FND-AUTH-02 | Seed the 14 roles and permission keys in the blueprint. Owner can create custom roles from existing keys. | Must |
| FND-AUTH-03 | Every server action checks the permission key and unit scope. RLS enforces the same rule in Postgres. | Must |
| FND-AUTH-04 | coaching.private\_notes.read, recruitment.candidate.read and finance.\* are never implied by a manager or technical role. | Must |
| FND-AUTH-05 | Revoking a role ends access on the next request, not at session expiry. | Must |
| FND-AUTH-06 | Break-glass access needs a reason, lasts 1 hour and alerts the owner. | Should |

### 7.4 Billing and payments

| ID | Requirement | Priority |
| --- | --- | --- |
| FND-PAY-01 | Every paid flow creates a billable order linked to its source record through an explicit join table. | Must |
| FND-PAY-02 | Orders produce invoices. Invoices support deposits, balances and multiple instalments. | Must |
| FND-PAY-03 | Checkout starts on the server with the server-held amount. The client never sends an amount. | Must |
| FND-PAY-04 | Webhooks verify the Paystack signature, then the server calls Verify Transaction and checks reference, amount, currency and status. | Must |
| FND-PAY-05 | A unique constraint on provider and transaction ID makes processing idempotent. Replays return the earlier result. | Must |
| FND-PAY-06 | Payment status (Unpaid, Pending, Partially paid, Paid, Overpaid, Refund pending, Partially refunded, Refunded, Disputed, Reversed) is computed from allocations. | Must |
| FND-PAY-07 | Amount or currency mismatches go to an exception queue and never fulfil. | Must |
| FND-PAY-08 | A scheduled job every 15 minutes verifies Pending intents older than 10 minutes. Intents expire after 24 hours. | Must |
| FND-PAY-09 | Refunds need finance.refund.approve, cannot exceed refundable balance and never delete the original transaction. | Must |
| FND-PAY-10 | Offline payments (cash, direct transfer to bank) can be recorded only by finance with proof upload and a second approver above ₦100,000. | Should |
| FND-PAY-11 | A provider interface isolates Paystack so Flutterwave can be added later. | Must |

### 7.5 Business events

| ID | Requirement | Priority |
| --- | --- | --- |
| FND-EVT-01 | Every state change writes a domain\_events row in the same transaction as the business update (transactional outbox). | Must |
| FND-EVT-02 | Event payloads hold IDs and references only. No names, emails, phone numbers or private text. | Must |
| FND-EVT-03 | A worker drains events through Supabase Queues. Each consumer records its own processing state. | Must |
| FND-EVT-04 | Failed events retry with backoff (1, 5, 15, 60 minutes) then move to a dead-letter view with an alert. | Must |
| FND-EVT-05 | Events carry type, version, unit, aggregate, actor, occurred\_at and correlation ID. | Must |

### 7.6 Files

| ID | Requirement | Priority |
| --- | --- | --- |
| FND-FILE-01 | Public and private buckets are separate. Private files are served only by signed URLs valid for 5 minutes. | Must |
| FND-FILE-02 | Uploads accept PDF, DOCX, JPG, PNG, WEBP. Max 10 MB for documents, 8 MB for images. | Must |
| FND-FILE-03 | Files get random names. Original filenames are stored as metadata only. | Must |
| FND-FILE-04 | Private uploads stay quarantined until a malware scan passes. | Should |
| FND-FILE-05 | Images are stripped of EXIF location data on upload. | Must |

### 7.7 Audit

| ID | Requirement | Priority |
| --- | --- | --- |
| FND-AUD-01 | Log logins, role changes, status changes, money actions, candidate shares, private file views, merges, exports and publishes. | Must |
| FND-AUD-02 | Audit rows are append-only for every application role. | Must |
| FND-AUD-03 | Owner can filter the audit log by actor, unit, action and date. | Must |

## 8. Crystal Clean

Crystal Clean ships in R1 as a quotation-first booking flow with field staff assignment. A customer goes from Instagram link to submitted request in three screens and under two minutes.

### Customer flow

1. Choose service: Residential, Deep, Office, Post-construction. Each card shows a one-line scope and From price only when an approved price exists.
2. Describe the space: property type, rooms or square metres, preferred date and time window (Morning, Afternoon), address with landmark, access notes, up to 6 photos.
3. Contact and submit: name, phone, email optional, consent to be contacted. Submit shows the reference, the status link and a WhatsApp button.

### Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| CLN-001 | Request form saves a draft in local storage and restores it after a reload. | Must |
| CLN-002 | Submit is idempotent on a client-generated key. A double tap creates one booking. | Must |
| CLN-003 | Service area is a configurable list of cities and areas. Requests outside it are accepted and flagged Out of area. | Must |
| CLN-004 | Manager builds a quotation from service line items, extras and transport. Quotes expire after a configurable period, default 7 days. | Must |
| CLN-005 | Customer accepts a quote on its status page. Acceptance locks the price and creates an invoice. | Must |
| CLN-006 | Deposit rule is configurable per service: none, percentage or fixed. Default 50% deposit until Thelma confirms. | Must |
| CLN-007 | Booking confirms when deposit rule is met and a date is fixed. | Must |
| CLN-008 | Manager assigns one or more staff. The system blocks overlapping assignments for the same person. | Must |
| CLN-009 | Staff see only their assigned jobs: time, address, landmark, access notes, customer first name and a masked call button. | Must |
| CLN-010 | Staff tap Start and Complete. Complete requires at least one photo unless the manager waives it. | Should |
| CLN-011 | Completion triggers a feedback request after 2 hours. Only completed bookings can leave a review. | Must |
| CLN-012 | Customer requests reschedule or cancel from the status page. Manager approves. Refund follows the cancellation policy. | Must |
| CLN-013 | Disputes open from the status page within 48 hours of completion. | Should |
| CLN-014 | Recurring plans generate individual bookings 14 days ahead. | Could (R3) |

### Admin views

- Board by status, with columns Submitted, Quoted, Awaiting payment, Confirmed, Assigned, In progress, Completed.
- Calendar by day and staff member, with drag to reassign.
- Job detail with two badges side by side: operational status and payment status.

### Acceptance scenario

Given a guest submits an office cleaning request in Calabar. When the manager quotes ₦120,000 and the guest pays the ₦60,000 deposit by bank transfer. Then the booking shows Confirmed and Partially paid, Thelma gets one push, and the assigned staff see the job and nothing else.

## 9. Coaching and the shared calendar

Coaching is the only R1 service a client can book and pay for in one sitting. It depends on one shared calendar for Thelma that also holds engagements, travel and blocked time.

### Shared calendar rules

| ID | Requirement | Priority |
| --- | --- | --- |
| COA-001 | Thelma has one calendar resource. Coaching, speaking, compere and manual blocks all reserve time on it. | Must |
| COA-002 | Postgres exclusion constraint on tstzrange prevents overlapping Held or Confirmed reservations on the same resource. | Must |
| COA-003 | Each session type adds buffer before and after. Engagements add travel time entered by the manager. | Must |
| COA-004 | Weekly availability rules plus date exceptions define bookable windows. | Must |
| COA-005 | Owner can sync confirmed items to Google Calendar as a one-way export (ICS feed with a secret URL). | Should |

### Booking flow

1. Client picks a session type. The card shows duration, delivery mode and fee only if approved.
2. Client picks a slot. Only slots that pass rules, buffers and minimum notice appear.
3. Server creates a Held reservation for 15 minutes (configurable) inside a transaction.
4. Client enters details and pays. A visible countdown shows the hold.
5. Verified payment converts Held to Confirmed. Expired holds release the slot.
6. Payment after expiry with a taken slot opens a Resolution task: offer a new slot or refund.

### Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| COA-006 | Session types configure name, description, duration, fee, mode (virtual, in person), notice, prep notes, cancel and reschedule policy. | Must |
| COA-007 | Enquiry-only session types skip checkout and create an enquiry. | Must |
| COA-008 | Clients need an account to manage bookings. Guests may book, then get an account invite. | Must |
| COA-009 | Virtual sessions store a meeting link entered by staff or generated per session. | Must |
| COA-010 | Reminders go 24 hours and 1 hour before. Reschedule cancels old reminders and schedules new ones. | Must |
| COA-011 | Private notes live in coaching\_private\_records. Only users with coaching.private\_notes.read and assigned to the client can read them. | Must |
| COA-012 | Intake asks only what scheduling and delivery need. No free-text health or trauma fields at launch. | Must |
| COA-013 | Client reschedules up to the policy cutoff without staff. Later changes need approval. | Should |

### Acceptance scenario

Given two clients open the same 10:00 slot. When both submit within one second. Then exactly one gets a Held reservation and the other sees: That time was just taken. Here are the nearest open times.

## 10. Compere, Speaking and Productions

These three units share one engagement and quotation engine in R1. Compere and Speaking keep separate public pages and forms. Productions adds project milestones in R3.

### Engagements: Compere and Speaking

| ID | Requirement | Priority |
| --- | --- | --- |
| ENG-001 | Request form captures organiser, organisation, event name, type, date, start and end time, venue, city, audience size, duration, budget range, recording permission, travel needs. Speaking adds topic and audience profile. | Must |
| ENG-002 | On submit, the server checks the shared calendar and labels the request Available, Conflict or Tentative conflict. The client never sees this label. | Must |
| ENG-003 | Manager can place a 72-hour tentative hold on the calendar while negotiating. | Must |
| ENG-004 | Quotation supports fee, travel, accommodation and per diem lines, plus deposit terms. | Must |
| ENG-005 | Accepted quote plus required deposit confirms the engagement and converts the hold. | Must |
| ENG-006 | Engagement detail stores run sheet file, contact on the day, dress code and arrival time. | Should |
| ENG-007 | After completion, manager can publish the engagement to the public portfolio with approval and consent from the organiser. | Should |
| ENG-008 | Press kit page offers a downloadable bio, headshots and topic list without an account. | Must |

### Productions

| ID | Requirement | Priority |
| --- | --- | --- |
| ENG-101 | Brief form captures service, project summary, deliverables, deadline, budget range, reference links and up to 5 files. | Must |
| ENG-102 | Brief creates an enquiry. Won converts it to a project record. | Must |
| ENG-103 | Quotations support versions. Only the latest sent version can be accepted. | Must |
| ENG-104 | Projects support milestone invoices, each with its own due date. | Must |
| ENG-105 | Projects track milestones, assignees and deliverable links with client approval status. | Could (R3) |
| ENG-106 | Portfolio items publish only with client consent recorded. | Must |

### Shared quotation behaviour

- Quote states: Draft, Sent, Viewed, Accepted, Declined, Expired, Superseded.
- The customer opens a quote by signed link. The page shows line items, totals, validity date and terms, then Accept and Pay deposit.
- Accepting a quote snapshots prices. Later price edits never change an accepted quote or issued invoice.

## 11. Recruitment Academy and Training

Recruitment ships in R2 as a lightweight ATS with three portals: employer, candidate and recruiter. Its hardest rule is privacy. An employer sees a candidate only after a recruiter shares that candidate for that employer’s assignment.

### Employers

| ID | Requirement | Priority |
| --- | --- | --- |
| REC-001 | Employer signs up with organisation name, contact person, business email, phone, industry, location. Optional CAC number and document upload. | Must |
| REC-002 | Verification states: Pending, Under review, Verified, Rejected, Suspended. Only Verified employers can submit paid requests. | Must |
| REC-003 | An employer organisation can invite colleagues as Admin or Viewer. | Should |
| REC-004 | Recruitment request captures role, headcount, experience, qualifications, salary range, location, work mode, hire date. | Must |
| REC-005 | Team replies with a package or quote. Payment confirms and creates an assignment for a recruiter. | Must |
| REC-006 | Employer dashboard shows requests, vacancies, shared candidates, interviews, invoices and messages. | Must |

### Candidates

| ID | Requirement | Priority |
| --- | --- | --- |
| REC-101 | Candidate profile holds summary, education, experience, skills, preferences, documents and consents. | Must |
| REC-102 | Profile completeness shows as a percentage with the next missing item named. | Should |
| REC-103 | CV upload accepts PDF and DOCX up to 5 MB, stored privately with versions. | Must |
| REC-104 | Each application snapshots the CV version used. Later uploads never change past applications. | Must |
| REC-105 | One active application per candidate per vacancy. Withdrawn applications can reapply if the vacancy allows. | Must |
| REC-106 | Candidates see status labels mapped from internal stages. Internal assessments never show. | Must |
| REC-107 | Candidates are never charged in R2. Any candidate fee needs legal sign-off first. | Must |

### Vacancies and pipeline

| ID | Requirement | Priority |
| --- | --- | --- |
| REC-201 | Vacancy states: Draft, Under review, Published, Closed, Filled, Archived. Only recruitment staff publish. | Must |
| REC-202 | Public job pages carry JobPosting structured data and never show employer contact details. | Must |
| REC-203 | Default pipeline: Submitted, Screening, Shortlisted, Interview, Offer, Placed. Terminal: Rejected, Withdrawn. | Must |
| REC-204 | Recruitment manager can add or rename non-terminal stages per pipeline version. Terminal stages are fixed. | Should |
| REC-205 | Pipeline board supports drag between stages, bulk move and reason codes for rejection. | Must |
| REC-206 | Sharing a candidate creates a candidate\_shares row with scope (profile, CV, both), approver and expiry, default 30 days. | Must |
| REC-207 | Interviews record time, mode, panel and outcome. Invites go to candidate and employer. | Must |
| REC-208 | Placement records employer, start date and fee basis. It closes the application as Placed. | Must |
| REC-209 | No automatic rejection. Any score shown is advisory and every rejection has a human actor. | Must |
| REC-210 | Candidate data retention defaults to 24 months after last activity, then anonymise. Pending legal confirmation. | Should |

### Training

| ID | Requirement | Priority |
| --- | --- | --- |
| TRN-001 | Programmes have cohorts with dates, capacity, fee and status. | Must |
| TRN-002 | Registration reserves a seat for 30 minutes during payment. Free cohorts confirm at once. | Must |
| TRN-003 | Waitlist opens when a cohort is full. Freed seats offer to the next person for 24 hours. | Should |
| TRN-004 | Attendance is recorded per session by staff on mobile. | Must |
| TRN-005 | Completion rule is configurable: minimum attendance percentage plus optional assessment flag. | Must |
| TRN-006 | Certificates issue only after a staff member approves completion. Each has a unique number and a public verify page. | Must |

## 12. HerHaven, Conference and vendors

HerHaven ships in R3 on the same programme engine as Training. The Conference module sells tickets with zero oversell and admits each ticket once. It is built for many editions, not one.

### HerHaven programmes

| ID | Requirement | Priority |
| --- | --- | --- |
| HHV-001 | Programme types: Mentorship, Leadership, Membership, Workshop, Networking, Initiative. Each uses the shared programmes and cohorts tables. | Must |
| HHV-002 | Each programme has an application form built from a fixed set of field types (text, choice, date, file). No free-form form builder. | Must |
| HHV-003 | Application states: Submitted, Under review, Accepted, Waitlisted, Declined, Withdrawn. | Must |
| HHV-004 | Approval and payment are separate. A paid programme shows Accepted, awaiting payment until paid. | Must |
| HHV-005 | Mentorship supports manual mentor matching with a reason note. | Should |
| HHV-006 | Member directory, messaging and forums are out of scope. | Won’t |

### Events and tickets

| ID | Requirement | Priority |
| --- | --- | --- |
| EVT-001 | Events configure name, slug, unit, theme, venue, dates, registration window, capacity, policies. | Must |
| EVT-002 | Ticket types configure name, price, quantity, per-order limit, sale window and visibility (public, code-only). | Must |
| EVT-003 | Checkout reserves inventory for 10 minutes using a row lock on ticket\_types. Expiry returns stock. | Must |
| EVT-004 | One order can hold several attendees. Each attendee gets their own ticket and email. | Must |
| EVT-005 | Ticket QR holds an opaque 128-bit token. The database stores only its hash. | Must |
| EVT-006 | Ticket email includes the QR, a PDF and an Add to wallet link where supported. | Should |
| EVT-007 | Free events skip payment and keep capacity controls. | Must |
| EVT-008 | Promo codes support fixed or percentage discounts with usage limits. | Could |
| EVT-009 | Attendee can transfer a ticket to another name until 48 hours before start. | Could |

### Check-in

| ID | Requirement | Priority |
| --- | --- | --- |
| EVT-101 | Check-in staff scan with the phone camera inside the admin PWA. No extra app. | Must |
| EVT-102 | Redemption is one atomic update: status Valid to Used where status is Valid. Zero rows means Already used. | Must |
| EVT-103 | Scan result screen is full-bleed colour plus a large label: Admit, Already admitted at 10:42, Not valid. Plus a haptic and sound cue. | Must |
| EVT-104 | Manual lookup by name or reference for broken QR codes. | Must |
| EVT-105 | Live dashboard shows checked-in count against capacity, refreshing through Realtime. | Must |
| EVT-106 | Check-in requires network in R3. Venue readiness checklist includes a dedicated router or data bundle. | Must |

### Vendors

| ID | Requirement | Priority |
| --- | --- | --- |
| EVT-201 | Vendor application captures business name, category, products, space needs, power needs, documents. | Must |
| EVT-202 | States: Submitted, Under review, Approved, Awaiting payment, Confirmed, Space assigned, Completed. Terminal: Rejected, Cancelled, Refunded. | Must |
| EVT-203 | Approval sends a payment link valid for 72 hours. Unpaid approvals release their space. | Must |
| EVT-204 | Event manager assigns spaces from a list of named slots. | Must |

## 13. Public website and CMS

The public site sells Thelma first and her services second. Content editors update every page from structured blocks, with no code changes and no free-form page builder.

### Homepage order

1. Hero: portrait, one-line positioning, two CTAs (Work with Thelma, Explore businesses).
2. Proof strip: media logos and selected credentials, approved only.
3. Businesses: one card per active unit with its primary action.
4. Featured work: three portfolio items.
5. Upcoming: next event or programme intake, hidden when none.
6. Testimonials: verified only, with consent on record.
7. Insights: three latest articles and the subscribe form.
8. Footer: contacts by unit, policies, social links.

### Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| WEB-001 | Pages are built from typed blocks: Hero, Rich text, Media, Card grid, CTA band, FAQ, Testimonials, Stats, Form embed, Event list. | Must |
| WEB-002 | Editorial states: Draft, In review, Scheduled, Published, Archived. Content editors draft. Owner or publisher approves. | Must |
| WEB-003 | Preview shows the exact page at mobile and desktop widths before publish. | Must |
| WEB-004 | Every publish stores a revision. Editors can restore any revision. | Must |
| WEB-005 | Units, services, prices, FAQs and policies are CMS records, shown wherever referenced. | Must |
| WEB-006 | A service with no approved price shows Request a quote. A price field cannot publish without an approver. | Must |
| WEB-007 | Each page sets title, description, OG image and canonical. Defaults come from the block content. | Must |
| WEB-008 | Structured data: Person on About, Organization, Service, Event, JobPosting, Article. | Must |
| WEB-009 | XML sitemap and robots rules regenerate on publish. Portals and admin are disallowed and noindex. | Must |
| WEB-010 | Images upload once and serve as AVIF or WebP at responsive sizes with required alt text. | Must |
| WEB-011 | Newsletter signup uses double opt-in and stores consent with policy version. | Must |
| WEB-012 | Slug changes create 301 redirects automatically. | Must |
| WEB-013 | Announcement banner with start and end dates. | Should |
| WEB-014 | Pages are statically rendered and revalidated on publish (ISR). | Must |

### Content we need from Thelma before R1 launch

- [ ] Approved bio, short and long versions
- [ ] Professional portraits, at least 6
- [ ] Logos for each unit, or approval to use wordmarks
- [ ] Service descriptions for R1 units
- [ ] Policies: privacy, terms, booking, refund (reviewed by a Nigerian lawyer)
- [ ] Media mentions with links
- [ ] Testimonials with written consent

## 14. Admin dashboard and mobile PWA

The admin PWA is Thelma’s business app. It installs as ThelmaSays Business, opens to a Today view and lets her act on any alert in two taps.

### Today view (mobile, 360 px)

| Zone | Content | Interaction |
| --- | --- | --- |
| Header | Greeting, date, unit filter chip (All units) | Tap chip to filter |
| Collections card | Verified today, this week, outstanding receivables, all in ₦ | Tap opens Finance |
| Needs you | Up to 5 items that need the owner: approvals, refunds, high-value quotes, conflicts | Swipe right to approve where allowed, tap to open |
| Next up | Next 3 calendar items with time and place | Tap opens the record |
| Activity | Latest 10 events across units | Pull to refresh, infinite scroll |

### Desktop dashboard

- Left sidebar with the groups from section 6. Collapsed to icons below 1280 px.
- KPI row: Net collections, Confirmed bookings, Pending enquiries, Overdue tasks, Outstanding receivables. Each shows the period and the date basis.
- Collections by unit as a horizontal bar chart. Pipeline by unit as a stacked bar.
- Global date filter states its basis: Payment date, Created date or Scheduled date.

### Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| ADM-001 | Admin manifest: id /admin, scope /admin/, start\_url /admin, display standalone, its own icons and name. | Must |
| ADM-002 | Install onboarding detects platform. Android shows the install prompt. iOS shows a 3-step Add to Home Screen guide with screenshots. | Must |
| ADM-003 | Enable notifications is a button inside the installed app. Never request permission on page load. | Must |
| ADM-004 | Settings lists registered devices with label, platform, last seen and a Remove action. | Must |
| ADM-005 | Sign out on a device revokes its push subscription. | Must |
| ADM-006 | Deep links open the exact record after re-checking session and permission. | Must |
| ADM-007 | Service worker caches shell, fonts, icons. Private API, payments, CVs, coaching and exports are network only. | Must |
| ADM-008 | Offline shows a branded screen with the last sync time. No stale money figures appear offline. | Must |
| ADM-009 | New versions show an Update ready bar and apply after the current form is saved. | Must |
| ADM-010 | All record tables use server pagination (25 rows), server filters and URL-synced state. | Must |
| ADM-011 | Command palette (Ctrl K) searches customers, bookings, references and pages. | Should |
| ADM-012 | Approve and refund actions show amount, customer and effect, then ask for re-auth if older than 10 minutes. | Must |
| ADM-013 | Every record page has a timeline, a notes tab and an attachments tab. | Must |
| ADM-014 | Mobile bulk actions are limited to status change and assign. Heavy bulk work stays on desktop. | Should |

### Performance budget for the admin app

- Shell under 150 KB of JavaScript, gzipped.
- Today view interactive in under 2.5 seconds on a mid-range Android over slow 4G.
- Any list loads its first page in under 800 ms at the 75th percentile.

## 15. Notifications

Notifications come only from committed domain events. One event fans out to recipients by rule, then to channels by priority and preference. The blueprint’s per-unit event matrices stand as the default rule set. This section adds the delivery contract.

### Pipeline

1. Business transaction commits the record and a domain\_events row.
2. Router reads the event, resolves recipients from rules and permissions, writes one notifications row per recipient. Unique key: event, recipient, category.
3. Dispatcher writes one notification\_deliveries row per channel and device. Unique key adds channel and destination.
4. Senders call Web Push, Resend or Realtime. Results update delivery state.

### Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| NTF-001 | Priorities: Critical, High, Normal, Low. Critical and High push by default. Normal goes to inbox with optional push. Low goes to inbox or daily digest. | Must |
| NTF-002 | Recipients resolve at send time, so a revoked staff member gets nothing. | Must |
| NTF-003 | Push title and body never contain names, amounts above zero kobo detail, CV text or coaching content. Example: New payment verified. Crystal Clean. Tap to review. | Must |
| NTF-004 | Each push carries a tag so repeats collapse, and a deep link URL. | Must |
| NTF-005 | Quiet hours default 10 PM to 7 AM. They hold external delivery for Normal and Low. Critical always delivers. High delivers unless the owner opts it into quiet hours. | Must |
| NTF-006 | Digest at 7 AM lists held and Low items grouped by unit. | Should |
| NTF-007 | Retries: 30 s, 2 min, 10 min, 1 hour. 404 or 410 from the push service revokes the subscription. | Must |
| NTF-008 | Time-bound notifications carry expires\_at. Expired items never send. | Must |
| NTF-009 | Inbox shows read, opened and delivery state per item. Accepted by push service is not shown as seen. | Must |
| NTF-010 | Preferences: per unit, per category, per channel, plus quiet hours. Stored per user. | Must |
| NTF-011 | Burst control: more than 5 events of one category in 10 minutes for one user collapse into one summary push. | Should |
| NTF-012 | Notification worker failure alerts the tech admin through Sentry, independent of push. | Must |

### Email

- Transactional sends from Resend on a verified thelmasays.com domain with SPF, DKIM and DMARC at p=quarantine after 30 days at p=none.
- Templates are versioned React Email components. Every send logs template, version, recipient, related record and provider ID.
- Marketing and transactional streams use separate sender subdomains so a marketing complaint never hurts receipts.

### Customer messages by channel

| Moment | Email | WhatsApp link | Portal |
| --- | --- | --- | --- |
| Request received | Yes | Yes, on confirmation page | Yes |
| Quote sent | Yes | Yes, staff send prefilled link | Yes |
| Payment verified and receipt | Yes | No | Yes |
| Reminder 24 h before | Yes | Later, through WhatsApp Business API | Yes |
| Ticket issued | Yes, with QR | No | Yes |

## 16. State machines

Every status field has an explicit transition table, enforced by one Postgres function per aggregate (for example fn\_booking\_transition). Any transition not listed is rejected with INVALID\_TRANSITION. Each accepted transition writes a history row and a domain event.

### Booking (cleaning, coaching, engagements)

| From | To | Who | Guard |
| --- | --- | --- | --- |
| Submitted | Under review | Manager | None |
| Under review | Quoted | Manager | Quote sent |
| Under review, Quoted | Awaiting payment | Customer | Quote accepted, invoice issued |
| Awaiting payment | Confirmed | System | Deposit rule met and date fixed |
| Confirmed | Assigned | Manager | Staff free for the slot |
| Assigned | In progress | Staff | On or after scheduled day |
| In progress | Completed | Staff, Manager | Completion record exists |
| Any open state | Cancelled | Manager, Customer within policy | Reason required. Refund evaluated |
| Completed | Disputed | Customer | Within 48 hours |
| Disputed | Completed, Cancelled | Manager | Resolution note |
| Cancelled | Under review | Owner | Reopen with reason, audited |

Coaching skips Quoted and Assigned. Its path is Held, Confirmed, Completed, with No-show as a terminal state.

### Calendar reservation

| From | To | Trigger |
| --- | --- | --- |
| (new) | Held | Slot chosen. Expires in 15 minutes |
| Held | Confirmed | Payment verified before expiry |
| Held | Expired | Timer elapsed |
| Expired | Resolution | Payment verified after expiry |
| Confirmed | Released | Booking cancelled |

### Payment intent

| From | To | Trigger |
| --- | --- | --- |
| Created | Pending | Checkout initialised with Paystack |
| Pending | Succeeded | Verified: reference, amount, currency, status match |
| Pending | Failed | Provider failure |
| Pending | Expired | 24 hours without result |
| Pending | Exception | Any mismatch |
| Succeeded | Refund pending, Reversed | Refund created or provider reversal |

### Job application

Submitted, Screening, Shortlisted, Interview, Offer, Placed. Any non-terminal stage can move to Rejected (recruiter, reason code) or Withdrawn (candidate). Moving backwards is allowed for recruiters and is audited. Placed, Rejected and Withdrawn are terminal.

### Ticket

Reserved, Valid, Used. Valid can move to Cancelled or Refunded. Used is terminal and cannot be cancelled.

## 17. Data model

One Postgres database with a schema per domain: core, crm, ops, rec, evt, fin, ntf, cms, audit. The blueprint’s entity tables (sections 48 to 57) are adopted as the logical model. Below are the conventions and the DDL for the tables that protect money and capacity, which must exist in week 1.

### Conventions

- Primary keys are uuid v7 for time ordering.
- Every table has created\_at, updated\_at (timestamptz) and created\_by.
- Money is bigint kobo plus a char(3) currency, default NGN. Never numeric for amounts in API payloads.
- Every unit-scoped table carries business\_unit\_id and an RLS policy that checks it.
- Status columns use Postgres enums per aggregate. Transitions go through functions, never direct UPDATE from the app role.
- Human references are unique, short and typed: CC-7K3Q9, CO-, EN-, PR-, RQ-, HH-, TK-, INV-2026-000123.
- Soft delete only where privacy law does not require hard delete. CVs and coaching records support hard delete with an audit tombstone.

### Core DDL (illustrative, Postgres 15)

```sql
create extension if not exists btree_gist;

create table core.business_units (
  id uuid primary key,
  organisation_id uuid not null references core.organisations(id),
  slug text not null unique,
  name text not null,
  kind text not null check (kind in ('content','service','recruitment','community','events')),
  status text not null default 'draft'
);

create table ops.resource_reservations (
  id uuid primary key,
  resource_id uuid not null references ops.resources(id),
  during tstzrange not null,
  status text not null check (status in ('held','confirmed','expired','released','resolution')),
  booking_id uuid references ops.bookings(id),
  expires_at timestamptz,
  exclude using gist (
    resource_id with =, during with &&
  ) where (status in ('held','confirmed'))
);

create table fin.payment_intents (
  id uuid primary key,
  order_id uuid not null references fin.billable_orders(id),
  reference text not null unique,
  expected_amount_kobo bigint not null check (expected_amount_kobo > 0),
  currency char(3) not null default 'NGN',
  status text not null,
  expires_at timestamptz not null
);

create table fin.payment_transactions (
  id uuid primary key,
  intent_id uuid references fin.payment_intents(id),
  provider text not null,
  provider_transaction_id text not null,
  amount_kobo bigint not null,
  currency char(3) not null,
  status text not null,
  verified_at timestamptz,
  raw jsonb not null,
  unique (provider, provider_transaction_id)
);

create table fin.payment_allocations (
  id uuid primary key,
  transaction_id uuid not null references fin.payment_transactions(id),
  invoice_id uuid not null references fin.invoices(id),
  amount_kobo bigint not null check (amount_kobo > 0),
  unique (transaction_id, invoice_id)
);

create table fin.webhook_receipts (
  provider text not null,
  event_key text not null,
  received_at timestamptz not null default now(),
  processing_status text not null,
  primary key (provider, event_key)
);

create table evt.tickets (
  id uuid primary key,
  attendee_id uuid not null references evt.event_attendees(id),
  ticket_type_id uuid not null references evt.ticket_types(id),
  token_hash bytea not null unique,
  status text not null check (status in ('reserved','valid','used','cancelled','refunded')),
  used_at timestamptz,
  used_by uuid
);

create table core.domain_events (
  id uuid primary key,
  type text not null,
  version int not null,
  business_unit_id uuid,
  aggregate_type text not null,
  aggregate_id uuid not null,
  actor_type text not null,
  actor_id uuid,
  correlation_id uuid,
  payload jsonb not null,
  occurred_at timestamptz not null default now()
);

create table ntf.notifications (
  id uuid primary key,
  event_id uuid not null references core.domain_events(id),
  recipient_id uuid not null,
  category text not null,
  priority text not null,
  title text not null,
  deep_link text not null,
  expires_at timestamptz,
  unique (event_id, recipient_id, category)
);
```

### Derived views

- fin.invoice\_balance: total, allocated, refunded, outstanding per invoice.
- fin.order\_payment\_status: maps balances to the ten payment states.
- ops.booking\_overview: booking with both statuses, next scheduled time and owner. Excludes coaching private records by design.

## 18. API contracts and conventions

Internal UI mutations use Server Actions that call domain services. Route Handlers exist only for webhooks, uploads, guest status pages, push subscriptions and public reads. The blueprint’s endpoint catalogue is adopted with the conventions below.

### Conventions

| Rule | Detail |
| --- | --- |
| Validation | Zod schema per input, shared between client and server. Server always re-validates. |
| Idempotency | Header Idempotency-Key required on every POST that creates money, inventory, bookings or applications. Keys stored 24 hours per actor. |
| Errors | Body: error.code, error.message, error.requestId, optional error.fields. Codes are SCREAMING\_SNAKE. |
| IDs | UUIDs in URLs. Human references only in guest routes, always paired with a signed token. |
| Pagination | Cursor based: ?cursor=...&limit=25. Response returns nextCursor. |
| Money | amountKobo as integer plus currency. Never formatted strings. |
| Time | ISO 8601 with offset. Server stores UTC. |
| Rate limits | Public forms 5 per minute per IP and 20 per hour. Auth 10 per 15 minutes per account. |
| Bot protection | Cloudflare Turnstile on public forms. |

### Key contracts

POST /api/payments/initialize

```json
// request
{ "invoiceId": "0193f2...", "channel": "bank_transfer" }
// response 200
{ "reference": "PAY-7K3Q9X2M", "authorizationUrl": "https://checkout.paystack.com/...", "expiresAt": "2026-12-19T12:00:00+01:00" }
```

The server reads the amount from the invoice. A client-supplied amount is ignored and logged.

POST /api/webhooks/paystack

1. Read raw body. Verify the signature header. Reject with 401 on failure.
2. Insert into webhook\_receipts. On conflict, return 200 at once.
3. Call Verify Transaction. Compare reference, amount, currency, status.
4. In one transaction: insert payment\_transaction, allocate to invoice, run transitions, write domain events.
5. Return 200 within 5 seconds. Heavy work moves to the queue.

POST /api/coaching/reservations

```json
// request
{ "sessionTypeId": "...", "startsAt": "2026-12-22T10:00:00+01:00" }
// response 201
{ "reservationId": "...", "status": "held", "expiresAt": "2026-12-22T09:15:00+01:00", "invoiceId": "..." }
// response 409
{ "error": { "code": "BOOKING_SLOT_UNAVAILABLE", "message": "That time was just taken.", "requestId": "..." } }
```

POST /api/tickets/check-in

```json
// request
{ "token": "base64url-128-bit", "eventId": "..." }
// response 200
{ "result": "admitted", "attendeeFirstName": "Ada", "ticketType": "Standard" }
// response 409
{ "result": "already_used", "usedAt": "2026-12-20T10:42:00+01:00" }
```

### Error code catalogue (starter set)

VALIDATION\_FAILED, UNAUTHENTICATED, FORBIDDEN, NOT\_FOUND, INVALID\_TRANSITION, BOOKING\_SLOT\_UNAVAILABLE, INVENTORY\_EXHAUSTED, RESERVATION\_EXPIRED, QUOTE\_EXPIRED, PAYMENT\_MISMATCH, REFUND\_EXCEEDS\_BALANCE, DUPLICATE\_APPLICATION, RATE\_LIMITED, IDEMPOTENCY\_CONFLICT.

## 19. Security, privacy and access control

Access is enforced twice: in server code and in Postgres RLS. A missing check in one layer must not leak data. AI-generated code makes this rule more important, not less, so every PR touching data access needs a negative test.

### RLS model

| Table group | Anonymous | Customer | Staff | Service role |
| --- | --- | --- | --- | --- |
| cms published content | Read | Read | Read, write by permission | Full |
| crm customers, enquiries | None | Own records | By unit assignment and permission | Full |
| ops bookings | Guest via signed token RPC only | Own | By unit and booking.read | Full |
| coaching\_private\_records | None | None | Assigned coach with coaching.private\_notes.read | Full, audited |
| rec candidates, documents | None | Own | recruitment.candidate.read in unit | Full |
| rec shared candidates (employer view) | None | Employer member with active share | Recruitment staff | Full |
| fin tables | None | Own invoices and receipts | finance.\* only | Full |
| audit logs | None | None | audit.read, insert only via function | Insert only |

Helper functions: auth\_has\_permission(key, unit\_id) and auth\_is\_owner\_of\_customer(customer\_id). Both are SECURITY DEFINER, stable and indexed.

### Security requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| SEC-01 | Service role key and VAPID private key exist only in server env. CI fails if either string pattern appears in client bundles. | Must |
| SEC-02 | Content Security Policy with nonces. No inline scripts except Next.js nonce scripts. | Must |
| SEC-03 | Rich text sanitised server-side with an allowlist. | Must |
| SEC-04 | Uploaded files served with Content-Disposition attachment and nosniff. Never rendered inline as HTML. | Must |
| SEC-05 | Dependency scanning and secret scanning on every PR. | Must |
| SEC-06 | Guest status tokens are HMAC-signed, scoped to one record and revocable. | Must |
| SEC-07 | Admin login alerts the owner on a new device. | Should |
| SEC-08 | Quarterly access review lists every staff member and their permissions for owner sign-off. | Should |

### Nigeria Data Protection Act 2023 alignment

This is product design guidance, not legal advice. A Nigerian data protection lawyer must confirm lawful bases, retention and any NDPC registration duty before go-live.

| Duty | Product feature |
| --- | --- |
| Transparency | Privacy notice linked on every form, with a short purpose line above the submit button |
| Lawful basis | Recorded per processing purpose in a register. Consent only where consent is the basis |
| Minimisation | Forms ask only for fields the workflow uses. Reviewed per module |
| Data subject rights | Self-serve export and delete request in account settings. Staff queue with 30-day timer |
| Retention | Configurable per data class. Nightly job anonymises expired records |
| Processors | Register of Supabase, Vercel, Paystack, Resend, Sentry with region and contract link |
| Cross-border transfer | Hosting region and transfer basis documented before launch |
| Breach | Runbook with severity levels and 72-hour regulator notification decision point |

## 20. Design system and UI specification

One token set drives the public site, portals and admin. The public site reads editorial and warm. The admin reads calm and dense. Both share tokens, components and accessibility rules. The palette stays provisional until Thelma approves brand colours.

### Colour tokens

| Token | Value | Use | Rule |
| --- | --- | --- | --- |
| color.brand.plum | #382B43 | Primary buttons, headings, admin sidebar | Text on it must be ivory or white |
| color.brand.ivory | #F7F4EF | Public page background | Not for admin tables, use white |
| color.ink | #25232A | Body text | Default text colour |
| color.brand.gold | #B49A78 | Accents, dividers, large display numerals | Fails AA for body text on ivory. Never use for text under 24 px |
| color.surface | #FFFFFF | Cards, admin canvas |  |
| color.border | #E4DFD8 | Dividers, inputs |  |
| color.status.success | #1F7A4D | Confirmed, Paid | Always with a label |
| color.status.warning | #B26B00 | Pending, Needs review | Always with a label |
| color.status.danger | #B42318 | Failed, Cancelled, destructive | Always with a label |
| color.status.info | #2F5D8A | Informational | Always with a label |
| color.status.neutral | #6B6670 | Draft, Archived | Always with a label |

Each unit may set one accent token used only for its icon and page header band.

### Type scale

| Token | Font | Size and line height | Use |
| --- | --- | --- | --- |
| display | Cormorant Garamond 600 | 48/56 desktop, 36/44 mobile | Public hero only |
| h1 | Cormorant Garamond 600 | 36/44, 28/36 mobile | Public page titles |
| h2 | Manrope 700 | 24/32 | Section titles everywhere |
| h3 | Manrope 600 | 18/26 | Card and panel titles |
| body | Manrope 400 | 16/24 | Default text |
| small | Manrope 500 | 14/20 | Labels, table cells |
| micro | Manrope 500 | 12/16 | Badges, timestamps |
| numeric | Manrope tabular-nums | Inherits | All money and counts |

Use Manrope for the admin as well, so the product needs two font families, not three. Self-host fonts with font-display swap.

### Spacing, radius, elevation

- Spacing scale in 4 px steps: 4, 8, 12, 16, 24, 32, 48, 64.
- Radius: 6 for inputs and buttons, 12 for cards, 999 for badges.
- Elevation: borders by default. One shadow level for menus and dialogs only.
- Touch targets at least 44 by 44 px. Admin rows at least 48 px tall on mobile.
- Breakpoints: 360, 768, 1024, 1280, 1536.

### Component states

Every interactive component ships with default, hover, focus-visible, active, disabled, loading and error states, documented in Storybook with a11y checks.

| Component | Key specs |
| --- | --- |
| Button | Primary, secondary, ghost, destructive. Loading keeps width and shows a spinner. Never disable without saying why |
| Input | Label above, hint below, error replaces hint. Phone input with +234 prefix. Amount input shows ₦ and formats on blur |
| Status badge | Dot plus label. Two badges side by side for operational and payment status |
| Data table | Sticky header, column chooser, saved views. On mobile becomes a stacked card list |
| Record timeline | Actor, action, time relative and absolute on hover or long-press |
| Confirm dialog | Title states the action. Body restates object and amount. Destructive button on the right |
| Countdown | Shows hold time left for reservations and tickets. Announces at 2 minutes for screen readers |
| Scan result | Full screen colour block, 32 px label, haptic plus sound |
| Empty state | Illustration optional, one line of help, one primary action |
| Toast | Success auto-hides after 4 s. Errors stay until dismissed |

### Accessibility

- WCAG 2.2 AA. Focus ring 2 px plum with 2 px offset, always visible on keyboard focus.
- Every form has an error summary at the top that links to each field.
- Respect prefers-reduced-motion. Motion under 200 ms, opacity and transform only.
- Charts include a data table alternative.

### Microcopy rules

- Buttons name the outcome: Pay ₦60,000 deposit, not Submit.
- Errors say what happened and what to do: Your card was declined. Try another card or pay by bank transfer.
- Status pages answer three things: where it is now, what happens next, when.

## 21. Non-functional requirements

These targets apply to every release. Each has a measurement method so it can fail a release gate.

| ID | Area | Target | Measured by |
| --- | --- | --- | --- |
| NFR-PERF-01 | Public Core Web Vitals | LCP 2.5 s or less, INP 200 ms or less, CLS 0.1 or less at p75 mobile | Vercel Speed Insights |
| NFR-PERF-02 | Public page weight | Under 1 MB first load, under 150 KB JS | Lighthouse CI on PR |
| NFR-PERF-03 | Admin list queries | p95 under 300 ms at 100k rows | pg\_stat\_statements, load test |
| NFR-PERF-04 | Webhook response | p99 under 5 s | Sentry transaction traces |
| NFR-REL-01 | Availability objective | 99.9% monthly for checkout and webhooks | Uptime monitor every 1 min |
| NFR-REL-02 | Event to notification | p95 under 30 s when providers are healthy | Event timestamps vs delivery accepted |
| NFR-REL-03 | Recovery point | 24 hours at launch. Enable PITR before conference ticket sales | Restore drill |
| NFR-REL-04 | Recovery time | 4 hours for database and storage | Restore drill each quarter |
| NFR-REL-05 | Storage backup | Nightly copy of private buckets to a separate encrypted bucket | Backup job log |
| NFR-SEC-01 | Admin MFA | 100% of privileged users | Weekly report |
| NFR-SEC-02 | Zero critical vulnerabilities at release | Dependency and SAST scans pass | CI gate |
| NFR-A11Y-01 | Accessibility | WCAG 2.2 AA, zero axe serious issues | axe in Playwright |
| NFR-DATA-01 | Integrity | Zero duplicate allocations, zero oversold tickets, zero overlapping reservations | Nightly invariant queries alert on any row |
| NFR-OBS-01 | Observability | Every request carries a request ID across logs, Sentry and events | Log sampling review |
| NFR-MAINT-01 | Code quality | TypeScript strict, ESLint clean, 80% line coverage on domain services | CI gate |
| NFR-COMPAT-01 | Browsers | Last 2 versions of Chrome, Safari, Firefox, Samsung Internet. iOS 16.4 or later for push | BrowserStack smoke suite |

### Invariant monitors

These queries run every hour in production and page the tech admin on any result.

- Allocations whose sum exceeds their transaction amount.
- Tickets with status valid beyond ticket type quantity.
- Reservations overlapping on one resource (should be impossible, monitor anyway).
- Payment intents Pending for more than 24 hours.
- Domain events unprocessed for more than 15 minutes.

## 22. Analytics and instrumentation

Business numbers come only from Postgres. Website analytics measure the journey before a record exists. The two never mix, and no personal data goes to the analytics tool.

### Tools

- Website: Plausible or Vercel Web Analytics, cookieless, so no consent banner is needed for analytics.
- Operations: SQL views in schema rpt, read by the admin dashboard.
- Errors and performance: Sentry with PII scrubbing on.

### Website event taxonomy

Format: object\_action, snake case. Properties never include names, emails, phones or free text.

| Event | Fires when | Properties |
| --- | --- | --- |
| cta\_clicked | Any primary CTA | unit, cta\_id, page |
| form\_started | First field focused | form\_id, unit |
| form\_step\_completed | Each step passes validation | form\_id, step |
| form\_submitted | Server accepts | form\_id, unit |
| checkout\_started | Payment initialised | unit, channel |
| checkout\_returned | Customer returns from Paystack | unit, outcome\_claimed |
| job\_viewed | Vacancy page view | vacancy\_slug |
| application\_submitted | Server accepts | vacancy\_slug |
| newsletter\_confirmed | Double opt-in done | source |
| pwa\_installed | appinstalled fires on admin | platform |
| push\_enabled | Subscription saved | platform |

### Operational metric definitions

One definitions file (rpt.metric\_definitions) holds the SQL for every KPI. Dashboard tiles read from it, so a metric means the same everywhere. The blueprint’s KPI table (section 64) is the starting set.

### Dashboard tiles at launch

| Tile | Basis |
| --- | --- |
| Net collections | Verified payments minus refunds, by payment date |
| Outstanding receivables | Issued invoices minus allocations, as of now |
| Confirmed bookings | By confirmation date |
| Pending enquiries over SLA | As of now |
| Median first response | By submission date, last 30 days |
| Booking conversion | Confirmed divided by eligible requests, by creation date |

## 23. Testing strategy and acceptance

In a one-month AI-assisted build, tests are the main control on quality. AI writes code fast, so humans must write or review the tests that guard money, capacity and privacy. A release ships only when its gate list is green.

### Test layers

| Layer | Tool | Must cover |
| --- | --- | --- |
| Database | pgTAP via supabase test db | Every RLS policy with allowed and denied cases, every transition function, every unique and exclusion constraint |
| Unit | Vitest | Pricing, deposit rules, payment status derivation, phone normalisation, permission resolution |
| Integration | Vitest plus local Supabase | Webhook replay, verify mismatch, refund limits, outbox to notification |
| Concurrency | k6 or a Node script with 50 parallel requests | Last ticket, same coaching slot, double webhook |
| End to end | Playwright, mobile and desktop projects | Every flow in the acceptance list below |
| PWA | Real Android and iPhone | Install, enable push, deep link, revoke |
| Accessibility | axe-core in Playwright | Every public and portal page |

### Blueprint acceptance tables

The blueprint’s acceptance tables for cleaning, recruitment, coaching, conference, payment integrity, PWA and permissions (section 75) are adopted in full as test cases. Each row becomes one automated test unless marked manual.

### Gherkin examples

```gherkin
Feature: Payment verification
  Scenario: Duplicate webhook does not double-credit
    Given an invoice INV-2026-000123 of 60000 naira is unpaid
    And Paystack sends charge.success for PAY-7K3Q9X2M twice
    When both webhooks are processed concurrently
    Then exactly one payment_allocation exists for the invoice
    And the invoice payment status is Paid
    And the owner receives exactly one push notification

  Scenario: Amount mismatch is held
    Given an intent expects 60000 naira
    When Paystack verifies a successful charge of 6000 naira
    Then the intent status is Exception
    And the booking stays Awaiting payment
    And a reconciliation exception task is assigned to finance

Feature: Employer isolation
  Scenario: Employer cannot see an unshared candidate
    Given candidate C applied to a vacancy of Employer A
    And no candidate_share exists for Employer B
    When a member of Employer B requests candidate C
    Then the response is 404 NOT_FOUND
```

### Release gates

- [ ] All Must requirements for the release pass their tests
- [ ] pgTAP RLS suite green, including denied cases
- [ ] Concurrency suite green 10 runs in a row
- [ ] Playwright suite green on mobile and desktop
- [ ] Push verified on one Android and one iPhone
- [ ] Lighthouse CI budgets met
- [ ] Restore drill done for R1 and R3
- [ ] Owner walkthrough signed off

## 24. Delivery plan: 4 weeks, AI-assisted

The build runs 20 working days in four weekly sprints. Each Friday ends with a deploy to staging and an owner walkthrough. R1 goes live to real customers at the end of week 2. If kickoff falls in late December, add 3 days for the 25 Dec, 26 Dec and 1 Jan public holidays.

*Diagram: Three releases go live at the end of weeks 2, 3 and 4 (4-week build · 3 release gates)*

Week 1 builds only shared foundation. Every later week ships a release gate that real customers can use.

### Day-by-day plan

| Days | Build | Done when |
| --- | --- | --- |
| Week 1, days 1 to 2 | Repo, Next.js, Supabase projects (dev, staging, prod), CI, Sentry, design tokens, base components, auth, MFA, roles seed | Staff invite and MFA login work on staging |
| Week 1, days 3 to 4 | Core schemas, RLS helpers, CRM, enquiries, audit, outbox, queue worker | pgTAP suite covers RLS for crm and audit |
| Week 1, day 5 | Billing tables, Paystack sandbox, initialise, webhook, verify, allocation, payment status view | Test payment yields one allocation under replay |
| Week 2, days 6 to 7 | Admin shell, PWA manifest, service worker, Web Push, inbox, device settings, Today view | Push arrives on a real Android and iPhone and deep links work |
| Week 2, days 8 to 9 | Public site, CMS blocks, publishing, SEO, Crystal Clean flow, quotations | A guest requests, receives a quote, pays deposit, gets confirmed |
| Week 2, day 10 | Shared calendar, Coaching holds, Compere, Speaking, Productions forms. Release gate R1 | R1 gate list green, go live |
| Week 3, days 11 to 13 | Employer and candidate portals, documents, vacancies, job pages, pipeline board, shares, interviews | An employer request reaches a placement in staging |
| Week 3, days 14 to 15 | Training cohorts, seats, attendance, certificates with verify page. Release gate R2 | R2 gate list green, go live |
| Week 4, days 16 to 17 | HerHaven programmes and applications on the programme engine. Events, ticket types, inventory holds, ticket email with QR | 50 parallel buyers never oversell the last 10 tickets |
| Week 4, day 18 | Check-in scanner, live attendance, vendors and spaces | Same ticket scanned twice shows Already admitted |
| Week 4, days 19 to 20 | Reports, reconciliation view, invariant monitors, restore drill, accessibility pass, handover docs. Release gate R3 | R3 gate list green, handover signed |

### How the AI-assisted workflow must run

1. Keep a CLAUDE.md or AGENTS.md at repo root with stack rules, folder layout, naming, money in kobo, no client amounts, RLS on every table.
2. Write one task file per requirement ID with inputs, outputs, states and the tests that prove it. Agents build from the task file, not from chat.
3. Generate the migration and pgTAP tests first. Review them by hand. Then generate services and UI.
4. A human reviews every diff that touches fin, rec, coaching or RLS. Everything else can merge on green CI.
5. Never let an agent edit an applied migration. New change, new migration.
6. Run the concurrency and RLS suites on every PR, not just before release.

### What cannot be compressed

| Dependency | Lead time | Owner | Start |
| --- | --- | --- | --- |
| Paystack live merchant approval | Days to weeks, outside our control | Thelma | Day 1 |
| Domain DNS, email SPF, DKIM, DMARC | 1 to 2 days | Thelma with tech lead | Day 1 |
| Brand content and photos | Depends on Thelma | Thelma | Day 1 |
| Policy review by a Nigerian lawyer | About 1 to 2 weeks | Thelma | Day 1 |
| Real-device PWA testing | Needs the owner’s phone | Thelma | Day 7 |

If any of these is late, the build still finishes on time. Only the public switch-on of that feature waits.

### Epic order

The blueprint’s 25 epics stand. Build order: EP-001, 004, 005, 006, 009, 008, 010, 002, 003, 007, 011, 012, 013, 014, 015, 016, 017, 018, 019, 020, 021, 022, 023, 024, 025.

## 25. Risks, open decisions and changes from the blueprint

The biggest risk is not code speed. It is AI-generated code that works in the demo but leaks data or double-counts money under real load. The second is client decisions arriving late. Both have owners and mitigations below.

### Top risks

| Risk | Likelihood | Impact | Mitigation | Owner |
| --- | --- | --- | --- | --- |
| AI code passes happy paths but breaks invariants | High | High | DB constraints first, pgTAP and concurrency suites on every PR, human review of fin and RLS diffs | Tech lead |
| One-month timeline slips | High | Medium | Weekly gates, cut Should items before Musts, unit switch-on can trail build | Tech lead |
| Paystack live approval delayed | Medium | High | Sandbox through build, apply day 1, units go live as quote-only until approved | Thelma |
| Holiday period cuts working days | High if kickoff is late Dec | Medium | Add 3 days or start 5 Jan 2027 | Thelma |
| Content and photos late | High | Medium | CMS drafts, unpublished units, launch with fewer units | Thelma |
| iOS push quirks | Medium | Medium | Test from week 2 on a real iPhone, inbox stays the source of truth | Tech lead |
| Candidate data exposure | Low | High | Share-based access, private storage, denied-case tests | Recruitment manager |
| Owner alert fatigue | Medium | Medium | Priority defaults, quiet hours, burst control | Product |

### Open decisions

| # | Decision | Needed by | Blocks |
| --- | --- | --- | --- |
| D1 | Do all units run through one legal entity and one Paystack account? | Day 1 | Live payments |
| D2 | Who owns Recruitment Academy: Productions, HerHaven or standalone? | Day 3 | Navigation, reporting |
| D3 | Approved prices or deposit rules per R1 service | Day 8 | Fixed-price checkout. Quote flow works without it |
| D4 | Crystal Clean service areas in Calabar and beyond | Day 8 | Out-of-area flag |
| D5 | Coaching session types, durations, fees and cancellation policy | Day 10 | Public coaching booking |
| D6 | Who pays for recruitment: employers only, or candidates too? | Day 11 | Recruitment payments |
| D7 | Candidate data retention period | Day 11 | Retention job |
| D8 | Next HerHaven Conference date, venue, ticket types and prices | Day 16 | Public ticket sales |
| D9 | Initial staff list and roles | Day 5 | Production permissions |
| D10 | Brand colours, fonts and logos | Day 6 | Final visual polish |

### Changes from the blueprint

| Area | Blueprint | This PRD | Why |
| --- | --- | --- | --- |
| Timeline | 8 phases, about 36 weeks at the calculator default | 4 weeks in 3 weekly-gated releases | Owner request, AI-assisted build, sharper scope |
| Mobile tabs | Home, Inbox, Business, Finance, More | Home, Inbox, Calendar, Finance, More | Thelma’s day runs on her schedule |
| Admin font | Inter or Manrope | Manrope only | Two font families instead of three |
| Gold colour | Brand colour | Accent only, never small text | Fails contrast on ivory |
| Offline payments | Not covered | Finance-only with proof and second approver | Bank transfers outside Paystack will happen |
| Guest links | Reference in URL | Reference plus signed token | A guessable reference must not expose a record |
| Candidate fees | Pending | Not charged in R2 | Legal risk until confirmed |
| Analytics | Privacy-aware tool | Cookieless tool, named event taxonomy | No consent banner, no PII leaks |

## 26. Appendix: glossary and traceability

### Glossary

| Term | Meaning |
| --- | --- |
| Business unit | A configurable division such as Crystal Clean or HerHaven |
| Billable order | The central record of what a customer owes for one commercial thing |
| Payment intent | One attempt to pay, with a reference and expected amount |
| Allocation | The part of a verified transaction applied to an invoice |
| Hold | A temporary reservation of time or inventory while payment happens |
| Domain event | An immutable record that something happened, written with the change |
| Outbox | Pattern where events are stored in the same transaction, then processed |
| Share | A time-limited grant letting an employer see one candidate |
| Deep link | A URL that opens a specific record inside the admin PWA |
| Kobo | One hundredth of a naira. All amounts are stored in kobo |

### Traceability: blueprint to PRD

| Blueprint part | PRD section |
| --- | --- |
| Part 1 Foundation | 1, 2, 4, 5 |
| Part 2 Public platform | 6, 13 |
| Part 3 Business modules | 8, 9, 10, 11, 12 |
| Part 4 Admin system | 7.3, 14 |
| Part 5 Payments | 7.4, 16, 17, 18 |
| Part 6 PWA | 14 |
| Part 7 Notifications | 7.5, 15 |
| Part 8 Automation and email | 15 |
| Parts 9 and 10 Architecture and database | 17, 18 |
| Part 11 Security and privacy | 7.6, 7.7, 19 |
| Part 12 Analytics | 22 |
| Part 13 UI and design | 5, 20 |
| Part 14 Roadmap | 3, 24 |
| Part 15 Testing | 23 |
| Parts 16 to 18 Operations, risk, scale | 21, 25 |

### Stack reference

Next.js App Router, React, TypeScript strict, Tailwind CSS, Radix primitives, Zod, React Hook Form, Supabase (Postgres, Auth, Storage, Queues, Cron, Realtime), Paystack, Resend with React Email, web-push with VAPID, Sentry, Vitest, Playwright, pgTAP, Vercel.
