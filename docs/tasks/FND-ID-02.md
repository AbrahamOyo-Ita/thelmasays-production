# FND-ID-02: Guest references and signed status links

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 1-2 |
| Priority | Must |
| PRD | §7.1, SEC-06 |
| Status | [x] Done (live run waits for Supabase, Q2) |

## Inputs
- Record id, record type

## Outputs
- Reference like CC-7K3Q9 (Crockford base32, no 0/O/1/I)
- HMAC token scoped to one record, 90-day expiry, revocable (core.guest_tokens)
- /r/[reference]?t=token

## States
- Active, Expired, Revoked

## Edge cases
- Reference alone returns 404
- Token for record A cannot open record B
- Collision retry on reference generation

## Tests that prove it (write first)
- [x] Vitest: token issue/verify, tampered token fails (tests/unit/guest-token.test.ts)
- [x] pgTAP: guest RPC returns row only with valid token hash (009)
- [x] Unit: 10k tokens unique; references alphabet (reference.test.ts)

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [x] Definition of done in CLAUDE.md met

## Result (18 Dec 2026)
- Migration 1100: core.guest_tokens (hash only, 90 days, revocable), fn_issue_guest_token (server only), fn_guest_enquiry_status (anon, reference plus token), fn_revoke_guest_tokens (enquiry write, audited).
- Every Crystal Clean request gets a private link; the confirmation shows "Track my request". /r/[reference] shows status, service, preferred day and area only: no name, phone or address. Referrer is never sent.
- Without a database the link opens a labelled demo status.
