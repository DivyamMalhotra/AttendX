# AttendX security audit

Audit date: 6 December 2026. Method: code review of the security-relevant source plus automated attack tests run against isolated, in-memory databases (OWASP Top 10 / ASVS used as the checklist). No production system, real payment gateway, mailbox or phone number was contacted. No secret values or personal data appear in this report.

Severity scale: Critical / High / Medium / Low / Info. "Retest" is the result of the test that now guards the finding.

## 1. Summary

- **Critical findings: 0. High findings: 1 (repository hygiene, mitigated in the working tree, history clean-up needs your decision).**
- Authorization, tenant isolation, CSRF, injection, file-upload and webhook controls held up under automated attack across all 249 routes and seven roles.
- The attack tests are now part of the suite (`security.test.js`, `attackPayloads.test.js`, `tenantIsolation.test.js`), so regressions fail CI.

## 2. Findings

### F-1 Real student list tracked in Git — High (privacy) — mitigated, follow-up required
- **Component:** repository (`backend/data/5G3_Student_List.csv`, about 160 lines of student data).
- **Evidence:** `git ls-files` listed the file; it was added in the baseline commit, so it is also in history.
- **Fix applied:** `git rm --cached` plus `backend/data/*.csv` in `.gitignore`. The local copy still works for the demo seeding (the seeder skips it when absent).
- **Still open:** the file remains in earlier commits and in any clone or GitHub copy that already exists. If the repository is, or ever becomes, public or shared outside the college, rewrite history (e.g. `git filter-repo --path backend/data/5G3_Student_List.csv --invert-paths`, then force-push) and tell the people on that list. I have not rewritten history without your go-ahead.
- **Retest:** `git ls-files | grep -i csv` is empty after the change.

### F-2 CI did not verify the React bundle or frontend dependencies — Medium
- **Evidence:** `.github/workflows/ci.yml` ran backend tests and a backend-only audit; `frontend/public/app` is committed but never rebuilt in CI.
- **Fix:** CI now audits frontend dependencies and rebuilds the bundle, failing if `public/app` differs from the source.

### F-3 No automated guard that every route requires authentication — Low
- **Fix:** `security.test.js` discovers all routes from the Express router and asserts 401 for anonymous callers, 403 for a forged CSRF token, and no 5xx for any role. A new route added without protection fails the test.

No other defects were found. Nothing was weakened to make a test pass.

## 3. What was tested and the result

| Area | What was attacked | Result |
|---|---|---|
| Passwords and sessions | bcrypt hashing with a dummy hash for unknown users (no user enumeration by timing), session regenerated on login and password change (fixation), cookie `HttpOnly`, `SameSite=Lax`, `Secure` in production, server-side Mongo session store, startup refuses a session secret under 32 characters or a "change-me" one in production | Held |
| Brute force | Rate limiters on login, API, sensitive actions (QR scan, payments); five wrong QR codes lock a student out of that window | Held (existing tests) |
| Password reset | Token stored only as SHA-256, single use, expiry, older links invalidated on a new request, all sessions reset | Held. The development-only "show reset link" shortcut is disabled in production by code (`!isProd`) |
| Seven-role authorization | Every role against every route with unknown and malformed ids; student, parent and teacher against every `/api/admin` route | No role reached anything it should not; zero server errors |
| HOD vs Administrator | Department scoping, no configuration/system/account powers for HOD | Held (`permissions.test.js`) |
| College isolation / IDOR | A teacher, student and administrator of college B called every id-taking route (116) with the id of every kind of college A record (about 15 kinds). College A's data was compared byte-for-byte before and after | No data returned, nothing modified |
| Ownership | Student vs another student's fees, receipts, submissions, tickets; parent vs unlinked children; teacher vs other teachers' classes; duty leave reviewed only by the mentor | Held (existing tests, plus the sweep) |
| CSRF | Missing and forged token on every state-changing route | 403 everywhere; payment/SMS webhooks are exempt by design and authenticated by signature |
| Injection | `$ne`, `$gt`, `$regex` objects in login and forgot-password bodies; operator objects and a catastrophic regex in query strings; `__proto__` / `constructor.prototype` in JSON bodies | Rejected or inert; no prototype pollution; no slowdown |
| XSS | Reviewed every `innerHTML` / `dangerouslySetInnerHTML` / `raw()` use: the older `html` template escapes all interpolated values and `raw()` is only used for developer-written icons; React escapes by default | No user-controlled markup path found. A browser-driven stored-XSS test was **not** run |
| Request hardening | Oversized body (413), broken JSON (400), wrong content type, array body, extra fields (strict Zod schemas) | Clean 4xx, no stack traces |
| Headers | CSP (self + Razorpay), `frame-ancestors 'none'`, `nosniff`, no `X-Powered-By`, `Cache-Control: no-store` on the API | Held |
| Files | Private coursework files only via `/api/files` after an ownership check; traversal strings, null bytes, unknown kinds; PHP, renamed executable, double extension and HTML-as-PDF uploads | Refused (400/415); an honest PDF is accepted as a control. Uploads are validated by magic bytes, not only MIME type |
| Payments | Amounts decided by the server, signature verification before the gateway is called, webhook signature mandatory, forged/tampered webhook, amount mismatch, unknown order, replay/duplicate callbacks idempotent, over-collection flagged, refunds authorized and bounded, financial records cannot be deleted | Held (existing + `attackPayloads.test.js`). Real Razorpay sandbox: **BLOCKED** (no credentials) |
| QR attendance | 15-second rotating HMAC code, secret never sent, previous code accepted for 3 s only, window frozen at start, teacher position becomes the centre, server-side distance and accuracy checks, 12 concurrent scans give one record, wrong-code lockout, other-section students get the same 404 as unknown windows | Held. Residual risk: a student can still pass a code to a friend in the room, or fake GPS; the teacher's final review is the control |
| Database integrity | Unique indexes (one open QR window per class, one accepted scan per student, one administrator per college), duplicate fee assignment, concurrency on scans | Held |
| Background jobs | Run under a lock, failures recorded, only administrators with the permission can trigger them | Held (`platform.test.js`) |
| Backups | Optional AES-256-GCM encryption with a 64-hex key, SHA-256 integrity record, only one backup at a time, administrator-only | Held. A real restore was never run against a live database |
| Exports / imports | CSV values starting with `=`, `+`, `-`, `@` are neutralised; import preview before confirm; duplicate roll numbers rejected | Held (`dataImport.test.js`) |
| Dependencies | `npm audit` for backend (production) and frontend | 0 vulnerabilities / 0 vulnerabilities |
| Secrets in the repository | No `.env`, key, credential or backup file in the tracked tree or in history; a pattern search for payment keys, cloud keys, database URLs with passwords and private keys found nothing; `.env.example` holds placeholders only; `backend/.env`, `.mongodb-data/`, `backups/`, `uploads/`, `credentials/` are ignored | Clean apart from F-1 |

## 4. Recommendations (not blockers)

1. Decide on F-1 history rewrite (above).
2. In production set `NODE_ENV=production`, a long random `SESSION_SECRET`, `COOKIE_SECURE` (default when production), real Razorpay keys **and** `RAZORPAY_WEBHOOK_SECRET`, `BACKUP_ENCRYPTION_KEY`, `HEALTH_TOKEN`, and SMTP/Twilio settings. Never reuse the demo password.
3. Rotate any credential that was ever pasted into chat, screenshots or shared archives.
4. Run behind HTTPS with `TRUST_PROXY` set correctly so rate limits use the real client address. Browsers also only share location over HTTPS, which the QR feature needs.
5. Add a browser-level stored-XSS test and an accessibility scan (axe) when time allows.

## 5. Limits of this audit

Automated and code-level only. No third-party penetration test, no fuzzing of the PDF generator, no test of real providers, no infrastructure or TLS review. "Held" means the tests I ran passed, not that no vulnerability exists.
