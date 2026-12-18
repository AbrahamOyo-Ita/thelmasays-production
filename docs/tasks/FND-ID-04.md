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
- [ ] pgTAP: invite insert denied without staff.invite
- [ ] Integration: accept after 72h fails
- [ ] Audit row on accept

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- DB done: core.staff_invites (hashed token, 72 h), fn_create_invite, fn_accept_invite. Email and screens need hosted Supabase (Q2).

## Staff sign-in result
- Screens: /admin/invite (preview via core.fn_invite_preview, create account or accept when signed in, email must match). Creating invites from Settings comes with the staff screen.
