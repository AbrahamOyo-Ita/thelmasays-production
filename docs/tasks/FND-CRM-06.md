# FND-CRM-06: Enquiry state machine

| Field | Value |
| --- | --- |
| Sprint | Week 1, days 3-4 |
| Priority | Must |
| PRD | §7.2, §16 |
| Status | [ ] Not started |

## Inputs
- fn_enquiry_transition(id, to, reason)

## Outputs
- history row, domain event

## States
- New, In progress, Quoted, Won, Lost, Spam

## Edge cases
- Won converts to unit record
- Invalid transition raises INVALID_TRANSITION
- App role cannot UPDATE status directly

## Tests that prove it (write first)
- [ ] pgTAP: every allowed edge passes, every other edge fails
- [ ] pgTAP: direct UPDATE denied

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met
