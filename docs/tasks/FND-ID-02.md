# FND-ID-02: Guest references and signed status links

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 1-2 |
| Priority | Must |
| PRD | §7.1, SEC-06 |
| Status | [ ] Not started |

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
- [ ] Vitest: token sign/verify, tampered token fails
- [ ] pgTAP: guest RPC returns row only with valid token hash
- [ ] Unit: 10k references unique, alphabet correct

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
