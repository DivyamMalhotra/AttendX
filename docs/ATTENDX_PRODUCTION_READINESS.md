# AttendX production readiness

Audit date: 6 December 2026. Companion reports: [feature audit](ATTENDX_FEATURE_AUDIT.md) and [security audit](ATTENDX_SECURITY_AUDIT.md).

## Final status: READY WITH LIMITATIONS

Why not plain READY: the items in "Limitations" below have not been verified (real payment/e-mail/SMS providers, accessibility tooling, load testing, offline PWA behaviour) and one repository clean-up decision is open (student list in Git history). Nothing found so far is a critical or high-severity vulnerability in the running application.

## Test totals (final run, after all changes)

| | Total | Passed | Failed | Skipped | Blocked |
|---|---|---|---|---|---|
| Backend integration | 304 | 304 | 0 | 0 | 0 |
| Browser (Playwright) | 54 | 54 | 0 | 0 | 0 |
| Stylesheet bundle check | 1 | 1 | 0 | 0 | 0 |
| React production build | 1 | 1 | 0 | 0 | 0 |
| Dependency audits (2) | 2 | 2 | 0 | 0 | 0 |

Items that could not run at all (real Razorpay sandbox, real e-mail/SMS delivery, Lighthouse, load test, axe/screen reader, offline PWA reload) are listed as **not tested** rather than counted as passed.

## Vulnerabilities

- Critical: 0 known.
- High: 0 in the application. 1 repository-hygiene item (real student list in Git history) mitigated in the working tree; history rewrite awaits a decision (security report F-1).
- Dependency audit: 0 vulnerabilities (backend, production) and 0 vulnerabilities (frontend).

## Performance (measured, coarse)

- About 3,400 authenticated API calls over every route and role: about 39 s total in-process with an in-memory database (about 11 ms per call). This is a functional smoke measure, not a load test.
- Not measured: Lighthouse scores, behaviour with tens of thousands of students, concurrent-user load, PDF generation time, memory growth over days.

## Accessibility

- Covered by existing and new tests: keyboard-operated command palette and dialogs, focus handling in dialogs, labelled controls, visible focus ring tokens, 44 px touch targets on phones, no sideways scrolling from 320 px to 1440 px on every page of every role.
- Not covered: automated WCAG 2.2 AA scan, screen-reader walkthrough, colour-contrast measurement of every state. Recommend adding `@axe-core/playwright` to `audit.spec.js`.

## Remaining external dependencies

- MongoDB (own instance or Atlas).
- Razorpay account (keys and webhook secret) for real payments, with `PAYMENT_PROVIDER=razorpay`; the built-in simulator is disabled in production.
- SMTP service for e-mail (password reset, notices) and, optionally, Twilio for SMS.
- HTTPS hosting. Browsers only allow device location (QR anti-proxy check) on HTTPS or localhost.

## Deployment requirements

1. `NODE_ENV=production`; a random `SESSION_SECRET` of at least 32 characters; `MONGODB_URI`; `APP_BASE_URL`; `TRUST_PROXY` set to the number of proxies in front.
2. `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`; register the webhook at `/api/fees/webhook`.
3. `SMTP_*` (and `TWILIO_*` if used); `BACKUP_ENCRYPTION_KEY` (64 hex characters); `HEALTH_TOKEN`.
4. Create the first administrator with `npm run admin:create`; do not use demo seeds or the demo password in production. `DEV_SHOW_RESET_LINK` must stay unset.
5. Run `npm run db:sync-indexes` once so the unique indexes exist before traffic.
6. Rebuild the front end (`cd frontend && npm run build`) and commit `frontend/public/app`; CI now fails if it is stale.
7. Keep `backend/.env`, backups and uploads out of Git and out of any archive you share.

## Limitations to accept or close before launch

1. Real provider integrations unverified here (payments, e-mail, SMS).
2. No load/performance/accessibility tooling results.
3. QR attendance cannot prove who holds the phone (a friend in the room, or a spoofed GPS); teachers keep the final say. A laptop without GPS widens the allowed area to its own location error.
4. Student list remains in Git history until you rewrite it.
5. Real backup restore into a live database was not exercised; only isolated-database tests.
