# AttendX frontend

Plain HTML, CSS and JavaScript modules, with no framework. The backend serves `public/` as static files, so there is nothing to build except the stylesheet bundle.

* `public/*.html`: one page per area (login, student, teacher, hod = the console for administrator, HOD, accounts clerk and exam cell; parent = restricted portal).
* `public/js/pages/<role>/`: one file per screen. Fee screens are in `pages/administration/`.
* `public/js/api/`: the only code that calls the server. `components/`, `services/`, `utils/` hold shared pieces.
* `public/css/`: source styles; `app.css` is generated.
* `public/sw.js` and `manifest.webmanifest`: installable app and offline viewing.

After changing any file in `public/css/`, run `node scripts/build-css.js` (or `npm run build:css` from this folder).

Full explanation: [../docs/architecture.md](../docs/architecture.md).

## React

Every screen is React. The entry points are `react/auth.jsx`, `react/student.jsx`, `react/teacher.js`, `react/console.js` (Administrator and staff consoles) and `react/parent.js`; each screen is one file in `react/pages/`, `react/student/`, `react/teacher/`, `react/console/`, `react/fees/` or `react/shared/`. The header, menus, dialogs and payment pop-up are still shared plain JavaScript.

New modules: attendance forecast and class insights (`student/InsightsPage.jsx`, `teacher/InsightsPage.jsx`), helpdesk (`student/HelpdeskPage.jsx`, `console/Helpdesk.jsx`, one shared conversation screen in `shared/TicketThread.jsx`), feedback surveys (`student/FeedbackPage.jsx`, `console/Surveys.jsx`) and placements (`student/PlacementPage.jsx`, `console/Placement.jsx`). Charts use the shared `components/Chart.jsx`.

After changing anything in `react/`, rebuild and commit `public/app/` too:

```bash
npm install
npm run build
```
