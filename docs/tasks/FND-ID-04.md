# FND-ID-04: Staff invitations with scoped role

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 1-2 |
| Priority | Must |
| PRD | §7.1, FND-AUTH-01 |
| Status | [~] Screens and server done; live test waits for Supabase (Q2) |

## Inputs
- email, role_id, business_unit_id(s)

## Outputs
- core.staff_invites (token hash, expires_at 72h)
- On accept: core.staff_memberships rows

## States
- Pending, Accepted, Expired, Revoked

## Edge cases
- Expired invite shows request-new message
- Invite reused twice fails
- Only users with staff.invite permission

## Tests that prove it (write first)
- [x] pgTAP: invite insert denied without staff.invite (001, 007, 008)
- [x] pgTAP: accept after 72h fails, preview says expired (006)
- [x] Audit row on invite, cancel and accept

## Done when
- [ ] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- DB done: core.staff_invites (hashed token, 72 h), fn_create_invite, fn_accept_invite. Email and screens need hosted Supabase (Q2).

## Staff sign-in result
- Screens: /admin/invite (preview via core.fn_invite_preview, create account or accept when signed in, email must match). Creating invites from Settings comes with the staff screen.

## Staff screen result (18 Dec 2026)
- /admin/settings/staff: invite form (roles from core.fn_invitable_roles), pending invitations with Resend and Cancel, current staff with two-step Remove access.
- Invite is committed before the email is sent; a failed email cancels it. Link uses the inviter's own site origin.
- Migration 0900 (safe invites) and 1000 (invitable-role column, fn_revoke_invite, one live invite per email and role, last-owner guard). pgTAP 007, 008. Integration: tests/integration/staff-invites.test.ts.
- Live email waits for Supabase and Resend keys (Q2).
