# S0-ADMIN: Admin PWA Today screen with demo data and test push

| Field | Value |
| --- | --- |
| Sprint | Sprint 0 |
| Priority | Must |
| PRD | §14 Today view, ADM-001, ADM-002, ADM-003 |
| Status | [x] Done, device test pending (18 Dec 2026) |

## Inputs
- Demo data clearly labelled
- VAPID keys (server env only)

## Outputs
- /admin Today: greeting, collections card, Needs you, Next up, Activity
- Mobile tab bar, desktop burgundy-900 sidebar
- manifest (id /admin, scope /admin/)
- service worker (shell cache, network-only API)
- Enable notifications button and Send test push

## States
- Not installed, installed, push unsupported, permission denied, subscribed, sending, sent, failed

## Edge cases
- iOS below 16.4 or not installed: explain Add to Home Screen first
- Permission never requested on load (ADM-003)
- Offline: branded screen, no money figures (ADM-008)

## Tests that prove it (write first)
- [ ] Manifest fields asserted by test
- [ ] Playwright: no Notification.requestPermission call on load
- [ ] check-client-secrets: VAPID private key absent from .next/static

## Done when
- [ ] Tests above pass in CI
- [ ] typecheck, lint, test green
- [ ] Definition of done in CLAUDE.md met

## Sprint 0 result
- [x] Manifest e2e, no permission request on load e2e, confirm dialog e2e, axe clean
- [x] Push route live on staging with VAPID keys
- [ ] Real-device push on Thelma's Android and iPhone not yet done (owner's phone needed)
