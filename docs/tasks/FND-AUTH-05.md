# FND-AUTH-05: Revocation applies on next request

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 1-2 |
| Priority | Must |
| PRD | §7.3 |
| Status | [x] Done (database and server) |

## Inputs
- Membership delete or role change

## Outputs
- Permissions read from DB per request (no JWT-cached permissions)

## States
- n/a

## Edge cases
- Open admin tab after revoke gets 403 on next action

## Tests that prove it (write first)
- [x] Integration: revoke then call action with same session: FORBIDDEN

## Done when
- [x] Tests above pass in CI
- [x] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Week 1 result
- Permissions read from Postgres per query, never from the JWT. pgTAP 001 revokes and checks the next query.
