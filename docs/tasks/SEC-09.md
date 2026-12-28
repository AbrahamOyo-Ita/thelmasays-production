# SEC-09: Rate limits on public forms

| Field | Value |
| --- | --- |
| Release | R1 Operate |
| Priority | Must |
| PRD | §18 Rate limits |
| Status | [x] Implemented (27 Dec 2026, D-060) |

## Inputs

POST requests to public form APIs and to Server Actions outside `/admin`.

## Outputs

A 429 `RATE_LIMITED` answer with `Retry-After` once an address passes 5 a minute or 20 an hour for one form.

## States

allowed, limited (per window).

## Edge cases

- Shared carrier addresses: counted per form, check fails open on counter errors. Launch headroom is OPEN-QUESTIONS Q18.
- No database: per-instance memory counter.
- Webhooks, cron, staff check-in and admin are never limited.
- No raw address is stored: buckets are SHA-256 hashes.

## Tests that prove it (write first)

- [x] pgTAP 025: service role counts and is limited; raw addresses refused; anon and signed-in users denied; table unreadable.
- [x] Unit: which paths are limited, address parsing, hashing, memory windows.
- [x] Concurrency: 40 parallel requests against a limit of 15 let exactly 15 through; both windows enforced.

## Done when

- [x] Tests above pass
- [x] typecheck, lint, test green
- [x] Definition of done in CLAUDE.md met
