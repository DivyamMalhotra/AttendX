# AttendX feature audit

Audit date: 6 December 2026. Scope: the working tree of this repository (including the uncommitted redesign, QR anti-proxy work and coursework changes). Everything ran against isolated, disposable databases (in-memory MongoDB). No production data was touched and no real payment, e-mail or SMS was sent.

Statuses: **PASS** = exercised by an automated test that ran green in this audit. **PARTIAL** = some of the behaviour is covered. **NOT TESTED** / **BLOCKED** = not verified here (reason given). Nothing is marked PASS without a test that ran.

## 1. Results at a glance

| Suite | Command | Result |
|---|---|---|
| Backend integration | `cd backend && npm test` | 304 of 304 passed, 0 failed, 0 skipped |
| Browser (Playwright) | `cd backend && npm run test:e2e` | 54 of 54 passed |
| Stylesheet bundle | `cd frontend && npm run check:css` | up to date |
| React production build | `cd frontend && npm run build` | built successfully |
| Dependency audit (backend, production) | `npm audit --omit=dev --audit-level=high` | 0 vulnerabilities |
| Dependency audit (frontend) | `npm audit --audit-level=high` | 0 vulnerabilities |

New this audit: `tests/integration/security.test.js`, `attackPayloads.test.js`, `tenantIsolation.test.js`, `tests/e2e/audit.spec.js`, a QR concurrency test, `tests/helpers/routes.js`.

## 2. Roles

Seven roles, all exercised: Administrator, HOD, Teacher, Student, Accounts Clerk, Exam Cell, Parent. Sign-in redirection per role is covered by `roleRouting.test.js` and the new `audit.spec.js` (each role lands on its own workspace).

## 3. Inventory and status by module

The inventory was taken from the source (`backend/src/routes` has 249 registered routes; `frontend/react` has the screens listed below), not from the brief.

| Area | Where | Status | Evidence |
|---|---|---|---|
| Sign-in, college code, logout, wrong password, CSRF token, session cookie flags | `auth.test.js`, `attackPayloads.test.js` | PASS | green |
| Forgot / reset password, expired and reused tokens | `auth.test.js`, `notifications.test.js`, e2e (earlier session) | PASS | green |
| Registration, role assignment, mass-assignment, exactly seven roles | `registration.test.js`, `permissions.test.js` | PASS | green |
| Student: dashboard, attendance, timetable, assignments, materials, results, fees, payments, duty leave, QR, announcements, notifications, library, campus, timeline, profile, insights, helpdesk, feedback, placement | `audit.spec.js` loads every page at 1366 px and 375 px with no console, script or API error | PASS (loads/clean) | green |
| Student workflows with data (assignment lifecycle, duty leave, fees, payments, refunds, QR) | `assignments`, `dutyLeave`, `fees`, `razorpay`, `refunds`, `lateFees`, `qrAttendance`, `coursework.spec.js` | PASS | green |
| Teacher: today, classes, attendance, QR window, assignments, submissions, materials, exams, leave requests, attendance watch, insights | `audit.spec.js`, `attendance`, `assignments`, `qrAttendance`, `coursework.spec.js` | PASS | green |
| Administrator console (all 18 pages), HOD, Accounts Clerk (fees workspace), Exam Cell | `audit.spec.js`, `permissions`, `fees`, `exams`, `analytics`, `dataImport`, `backup`, `platform` | PASS | green |
| Parent portal (linked children only, published marks, fees, payment) | `parentPortal.test.js`, `audit.spec.js` | PASS | green |
| Helpdesk, surveys, placement, mentoring, facilities, library, announcements | their integration tests | PASS | green |
| Notifications, e-mail/SMS queue, retries, webhooks | `notifications.test.js` | PASS with fake providers; real providers **BLOCKED** (no credentials in this environment) |
| Backup creation/verify, import preview, CSV validation, formula injection | `backup.test.js`, `dataImport.test.js` | PASS (isolated database; a destructive restore was never run against the real database) |
| PWA install button behaviour, service worker scope | `install.spec.js` | PASS; offline/reconnect behaviour in a real browser: **NOT TESTED** |
| Command palette, mobile bottom bar, More sheet, tables to cards | `responsive.spec.js` | PASS |
| Responsive (no sideways scroll) | `responsive.spec.js` at 320/375/768/1024/1366/1440, plus `audit.spec.js` at 375 for every page of every role | PASS |

## 4. Interaction coverage

- Every menu link of every role (header tabs, sub-menu, phone bar, More sheet) was discovered from the DOM and visited on desktop and phone sizes; each page had to show a heading, no error state, no script/console error, and no API response of 400 or higher.
- Command palette (Ctrl+K, search, keyboard, role-restricted results): `responsive.spec.js`.
- Buttons inside pages are covered where a workflow test drives them (assignment create/submit/grade, payment, QR, refunds, fee structures, import). Buttons that no test presses are **not** individually verified.

## 5. API and database coverage

- All 249 registered routes were called by every role with an unknown id and a malformed id (about 3,400 calls): zero server errors, no stack traces, no hung routes (the one streaming route, `/api/events`, is covered by `platform.test.js`).
- Anonymous callers receive 401 on every protected route; forged CSRF tokens are refused on every state-changing route.
- Database behaviour: unique indexes (one open QR window per class, one accepted scan per student, one administrator per college), duplicate prevention for fees and attendance, concurrency (12 simultaneous QR scans produce exactly one record).

## 6. Bugs and defects found and fixed

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | High (privacy) | `backend/data/5G3_Student_List.csv`, a real student list, was tracked by Git | Removed from the index (`git rm --cached`), `backend/data/*.csv` added to `.gitignore`. The local file is untouched. It still exists in Git history; see the security report |
| 2 | Medium | CI did not check that the committed React bundle (`frontend/public/app`) matches the source, and did not audit frontend dependencies | Two CI steps added in `.github/workflows/ci.yml` |
| 3 | Medium (fixed earlier in the same work) | QR attendance accepted codes for up to 2 periods, location was an optional college-wide setting only, and a laptop without GPS could not open a window | 15-second rotation with 3-second grace, teacher device location becomes the classroom centre (50 m default), student position checked on the server, accuracy handling for laptops |
| 4 | Low | No test enumerated routes, so a new unprotected route could have gone unnoticed | `security.test.js` now discovers routes automatically |

No further code defects were found by the sweeps. That is a statement about what the tests cover, not a guarantee.

## 7. Not tested / blocked (honest list)

- **Real Razorpay, e-mail and SMS providers**: BLOCKED (no sandbox credentials supplied). The signature, webhook, amount and replay logic is tested against fakes and the simulator.
- **Lighthouse, large-dataset and load/memory-leak testing**: NOT RUN. Only a coarse measurement exists (section 8).
- **Screen-reader, colour-contrast and WCAG 2.2 AA review**: NOT RUN with tooling. Keyboard handling of dialogs and the palette is covered by existing tests; focus rings exist in the design tokens.
- **PWA offline reload and update flow in a real browser**: NOT TESTED.
- **Laptop/phone camera scanning on real hardware**: verified earlier only with a synthetic camera feed.
- **Scheduled backups and background jobs on a long-running server**: job locking and failure recording are tested; real schedules over days are not.

## 8. Measurements

- 3,400+ authenticated API calls across all routes and roles completed in about 39 s on a developer laptop with an in-memory database (about 11 ms each).
- Full integration suite: about 9 min 14 s (304 tests); browser suite: 5 min 6 s (54 tests).

## 9. Files modified by this audit

`.gitignore`, `.github/workflows/ci.yml`, `backend/data/5G3_Student_List.csv` (untracked only), `backend/tests/integration/qrAttendance.test.js` (concurrency test), new: `backend/tests/integration/security.test.js`, `attackPayloads.test.js`, `tenantIsolation.test.js`, `backend/tests/e2e/audit.spec.js`, `backend/tests/helpers/routes.js`, and these three reports.
