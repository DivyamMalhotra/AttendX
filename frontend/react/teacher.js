// Entry point of the teacher app: the menu, and which React screen each address opens.
import { startApp } from '../public/js/services/app.js';
import { courseworkApi } from '../public/js/api/phase2.js';
import Today from './teacher/TodayPage.jsx';
import Classes from './teacher/ClassesPage.jsx';
import Session from './teacher/SessionPage.jsx';
import Summary from './teacher/SummaryPage.jsx';
import Exams from './teacher/ExamsPage.jsx';
import AttendanceWatch from './teacher/AttendanceWatchPage.jsx';
import LeaveRequests from './teacher/LeaveRequestsPage.jsx';
import Assignments from './teacher/AssignmentsPage.jsx';
import Submissions from './teacher/SubmissionsPage.jsx';
import Materials from './teacher/MaterialsPage.jsx';
import Insights from './teacher/InsightsPage.jsx';
import Announcements from './shared/AnnouncementsPage.jsx';

const item = (key, label, icon) => ({ key, route: key, label, icon });

const nav = [
  { section: 'Home', items: [item('today', 'Today', 'clock'), item('announcements', 'Announcements', 'bell')] },
  { section: 'Attendance', items: [item('classes', 'My classes', 'classes'), item('attendance-watch', 'Attendance watch', 'alert'), item('insights', 'Class insights', 'chart'), item('duty-leave', 'Leave requests', 'calendar')] },
  { section: 'Academics', items: [item('assignments', 'Assignments', 'list'), item('materials', 'Study material', 'receipt'), item('exams', 'Examinations', 'list')] }
];

const route = (pattern, menu, screen) => ({ pattern, nav: menu, load: async () => ({ default: screen }) });

const routes = [
  route('today', 'today', Today),
  route('classes', 'classes', Classes),
  route('session/new/:subjectId', 'classes', Session),
  route('session/edit/:sessionId', 'classes', Session),
  route('summary/:subjectId', 'classes', Summary),
  route('assignments', 'assignments', Assignments),
  route('assignment/:id', 'assignments', Submissions),
  route('materials', 'materials', Materials),
  route('exams', 'exams', Exams),
  route('exam/:id', 'exams', Exams),
  route('attendance-watch', 'attendance-watch', AttendanceWatch),
  route('duty-leave', 'duty-leave', LeaveRequests),
  route('insights', 'insights', Insights),
  route('announcements', 'announcements', Announcements)
];

startApp({ role: 'teacher', nav, routes, defaultRoute: 'today' }).then(ctx => {
  if (!ctx) return;
  // the menu shows how many submissions are waiting to be graded
  courseworkApi.assignments()
    .then(rows => ctx.shell.setBadge('assignments', rows.reduce((n, a) => n + Math.max(0, a.submissionCount - a.gradedCount), 0)))
    .catch(() => {});
});
