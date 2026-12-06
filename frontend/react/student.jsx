// Entry point of the student app: the menu, and which React screen each address opens.
import { startApp } from '../public/js/services/app.js';
import { studentApi } from '../public/js/api/endpoints.js';
import { noticeApi } from '../public/js/api/phase2.js';
import Dashboard from './student/DashboardPage.jsx';
import Attendance from './student/AttendancePage.jsx';
import Qr from './student/QrPage.jsx';
import Timetable from './student/TimetablePage.jsx';
import DutyLeave from './student/DutyLeavePage.jsx';
import Assignments from './student/AssignmentsPage.jsx';
import Materials from './student/MaterialsPage.jsx';
import Results from './student/ResultsPage.jsx';
import Fees from './student/FeesPage.jsx';
import Payments from './student/PaymentsPage.jsx';
import Library from './student/LibraryPage.jsx';
import Announcements from './shared/AnnouncementsPage.jsx';
import Notifications from './student/NotificationsPage.jsx';
import Timeline from './student/TimelinePage.jsx';
import Profile from './student/ProfilePage.jsx';
import Insights from './student/InsightsPage.jsx';
import Helpdesk from './student/HelpdeskPage.jsx';
import Feedback from './student/FeedbackPage.jsx';
import Placement from './student/PlacementPage.jsx';
import { ticketPage } from './shared/TicketThread.jsx';
import { helpdeskApi } from '../public/js/api/phase2.js';

const item = (key, label, icon) => ({ key, route: key, label, icon });

const nav = [
  { section: 'Home', items: [item('dashboard', 'Overview', 'grid'), item('announcements', 'Announcements', 'bell'), item('notifications', 'Notifications', 'bell'), item('timeline', 'My timeline', 'list'), item('profile', 'Profile', 'user')] },
  { section: 'Attendance', items: [item('attendance', 'My attendance', 'chart'), item('insights', 'Attendance forecast', 'alert'), item('qr', 'Mark attendance', 'check'), item('timetable', 'Timetable', 'clock'), item('duty-leave', 'Leave', 'calendar')] },
  { section: 'Academics', items: [item('assignments', 'Assignments', 'list'), item('materials', 'Study material', 'classes'), item('results', 'Results', 'chart')] },
  { section: 'Finance', items: [item('fees', 'Fees & payments', 'card'), item('payments', 'History & receipts', 'receipt')] },
  { section: 'Campus', items: [item('campus', 'Library', 'classes'), item('helpdesk', 'Helpdesk', 'bell'), item('feedback', 'Feedback', 'check'), item('placement', 'Placements', 'users')] }
];

const SCREENS = {
  dashboard: Dashboard, attendance: Attendance, qr: Qr, timetable: Timetable, 'duty-leave': DutyLeave,
  assignments: Assignments, materials: Materials, results: Results, fees: Fees, payments: Payments, campus: Library,
  announcements: Announcements, insights: Insights, helpdesk: Helpdesk, feedback: Feedback, placement: Placement, notifications: Notifications, timeline: Timeline, profile: Profile
};
const routes = Object.entries(SCREENS).map(([name, screen]) => ({ pattern: name, nav: name, load: async () => ({ default: screen }) }));
const Ticket = ticketPage({ role: 'student', detail: helpdeskApi.studentDetail, reply: helpdeskApi.studentReply, close: helpdeskApi.studentClose }, '#helpdesk');
routes.push({ pattern: 'helpdesk/:id', nav: 'helpdesk', load: async () => ({ default: Ticket }) });

startApp({ role: 'student', nav, routes, defaultRoute: 'dashboard' }).then(ctx => {
  if (!ctx) return;
  // Menu counts stay current: once on load and again whenever the server pushes a "notification" event.
  const refreshBadges = () => {
    studentApi.notifications({ limit: 1 }).then(({ meta }) => ctx.shell.setBadge('notifications', meta.unread || 0)).catch(() => {});
    noticeApi.feed({ unread: true }).then(rows => ctx.shell.setBadge('announcements', rows.length)).catch(() => {});
  };
  refreshBadges();
  ctx.live.always('notification', refreshBadges);
});
