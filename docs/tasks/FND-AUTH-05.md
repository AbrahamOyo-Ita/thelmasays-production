# FND-AUTH-05: Revocation applies on next request

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 1-2 |
| Priority | Must |
| PRD | §7.3 |
| Status | [ ] Not started |

## Inputs
- Membership delete or role change

## Outputs
- Permissions read from DB per request (no JWT-cached permissions)

## States
- n/a

## Edge cases
- Open admin tab after revoke gets 403 on next action

## Tests that prove it (write first)
- [ ] Integration: revoke then call action with same session: FORBIDDEN

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
