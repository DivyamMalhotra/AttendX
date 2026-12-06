// Entry point of both consoles. admin.html (data-console="admin") is the Administrator's console only; hod.html serves
// the HOD, Accounts Clerk and Exam Cell and never contains an Administrator page.
import { startApp } from '../public/js/services/app.js';
import Overview from './console/Overview.jsx';
import Sections from './console/Sections.jsx';
import Teachers from './console/Teachers.jsx';
import Students from './console/Students.jsx';
import StaffAccounts from './console/StaffAccounts.jsx';
import Mentoring from './console/Mentoring.jsx';
import Timetables from './console/Timetables.jsx';
import Exams from './console/Exams.jsx';
import LeaveTypes from './console/LeaveTypes.jsx';
import Announcements from './console/Announcements.jsx';
import AttendanceReports from './console/AttendanceReports.jsx';
import Analytics from './console/Analytics.jsx';
import AtRisk from './console/AtRisk.jsx';
import Library from './console/Library.jsx';
import ImportExport from './console/ImportExport.jsx';
import Settings from './console/Settings.jsx';
import JobsBackups from './console/JobsBackups.jsx';
import AuditLog from './console/AuditLog.jsx';
import FeeOverview from './fees/FeeOverview.jsx';
import FeeStructures from './fees/FeeStructures.jsx';
import FeeAssignments from './fees/FeeAssignments.jsx';
import Transactions from './fees/Transactions.jsx';
import FeeReports from './fees/FeeReports.jsx';
import Refunds from './fees/Refunds.jsx';
import Helpdesk, { StaffTicket } from './console/Helpdesk.jsx';
import Surveys, { SurveyResults } from './console/Surveys.jsx';
import Placement, { PlacementApplicants } from './console/Placement.jsx';
import { helpdeskApi } from '../public/js/api/phase2.js';
import { leaveReviewPage } from './shared/LeaveReview.jsx';

const UnassignedLeave = leaveReviewPage({
  unassigned: true,
  subtitle: 'Pending requests whose student has no mentor. Assign a mentor under People → Mentors so a teacher can decide them. The Administrator does not decide leave.'
});

/*
 * Every entry lists the roles it is for and the permissions that make it useful; the menu and the addresses only include
 * entries that match both (the server enforces the same rules on every request).
 */
const A = 'admin', H = 'hod', C = 'accounts_clerk', E = 'exam_cell';
const ADMIN_PAGE = document.body.dataset.console === 'admin';

//   group,        address,              label,                icon,       screen,            permissions,                                     roles
const ALL_ENTRIES = [
  ['Management', 'overview', 'Overview', 'grid', Overview, ['dashboard.view'], [A]],
  ['Management', 'sections', 'Sections', 'classes', Sections, ['roster.manage'], [A]],
  ['Management', 'teachers', 'Teachers', 'user', Teachers, ['roster.manage'], [A]],
  ['Management', 'students', 'Students', 'users', Students, ['students.manage', 'students.view'], [A, H]],
  ['Management', 'access', 'Staff accounts', 'user', StaffAccounts, ['roles.manage'], [A]],
  ['Management', 'mentoring', 'Mentors & parents', 'users', Mentoring, ['mentors.manage', 'parents.manage'], [A]],
  ['Management', 'timetable', 'Timetables', 'clock', Timetables, ['timetable.manage', 'timetable.view'], [A]],
  ['Management', 'exams', 'Examinations', 'list', Exams, ['exams.configure', 'marks.review', 'results.publish', 'results.view'], [A, E, H]],
  ['Management', 'leave-types', 'Leave types', 'calendar', LeaveTypes, ['leave.configure'], [A]],
  ['Management', 'duty-leave', 'Unassigned leave', 'calendar', UnassignedLeave, ['leave.review'], [A]],
  ['Management', 'announcements', 'Announcements', 'bell', Announcements, ['announcements.publish', 'announcements.view'], [A]],
  ['Attendance', 'attendance', 'Reports', 'chart', AttendanceReports, ['attendance.view'], [A, H]],
  ['Attendance', 'analytics', 'Analytics', 'chart', Analytics, ['analytics.view'], [A, H]],
  ['Attendance', 'at-risk', 'At-risk students', 'alert', AtRisk, ['analytics.atRisk'], [H]],
  ['Fees', 'fees/overview', 'Overview', 'card', FeeOverview, ['fees.view', 'payments.view'], [C]],
  ['Fees', 'fees/structures', 'Structures', 'list', FeeStructures, ['fees.configure', 'fees.view'], [C]],
  ['Fees', 'fees/assign', 'Assign', 'users', FeeAssignments, ['fees.assign', 'fees.view'], [C]],
  ['Fees', 'fees/transactions', 'Transactions', 'receipt', Transactions, ['payments.view'], [C]],
  ['Fees', 'fees/reports', 'Reports', 'chart', FeeReports, ['fees.view'], [C]],
  ['Fees', 'fees/refunds', 'Refunds & late fees', 'receipt', Refunds, ['refunds.request', 'refunds.approve', 'latefees.waive', 'fees.configure'], [C]],
  ['Campus', 'library', 'Library', 'classes', Library, ['library.manage'], [A]],
  ['Campus', 'helpdesk', 'Helpdesk', 'bell', Helpdesk, ['helpdesk.manage'], [A, H, C, E]],
  ['Campus', 'surveys', 'Feedback surveys', 'chart', Surveys, ['surveys.manage'], [A, H]],
  ['Campus', 'placement', 'Placements', 'users', Placement, ['placement.manage'], [A, H]],
  ['Data', 'data', 'Import & export', 'download', ImportExport, ['imports.manage', 'reports.export'], [A, E, H]],
  ['Admin', 'settings', 'Settings', 'gear', Settings, ['settings.manage'], [A]],
  ['Admin', 'system', 'Jobs & backups', 'gear', JobsBackups, ['system.health', 'system.jobs', 'system.backup'], [A]],
  ['Admin', 'audit', 'Audit Logs', 'list', AuditLog, ['audit.view'], [A]]
];

// the Administrator page keeps only Administrator entries; the staff page drops them (and any entry left without a role)
const ENTRIES = ALL_ENTRIES
  .map(e => [...e.slice(0, 6), ADMIN_PAGE ? e[6].filter(r => r === A) : e[6].filter(r => r !== A)])
  .filter(e => e[6].length);

// every entry belongs to a workspace (a tab in the header); entries keep their order inside it
const WORKSPACE = ADMIN_PAGE
  ? { settings: 'Settings', system: 'System', audit: 'System',
      sections: 'College', teachers: 'College', students: 'College', access: 'College', mentoring: 'College', timetable: 'College',
      'leave-types': 'College', 'duty-leave': 'College', announcements: 'College', library: 'College', helpdesk: 'College', surveys: 'College', placement: 'College',
      overview: 'Reports', attendance: 'Reports', analytics: 'Reports', exams: 'Reports', data: 'Reports' }
  : { overview: 'Overview', students: 'People', attendance: 'Attendance', analytics: 'Attendance', 'at-risk': 'Attendance', exams: 'Academics',
      'fees/overview': 'Fees', 'fees/structures': 'Fees', 'fees/assign': 'Fees', 'fees/transactions': 'Fees', 'fees/reports': 'Fees', 'fees/refunds': 'Fees', helpdesk: 'Services', surveys: 'Services', placement: 'Services', data: 'Data' };
const ORDER = ADMIN_PAGE ? ['Settings', 'System', 'College', 'Reports'] : ['Overview', 'People', 'Attendance', 'Academics', 'Fees', 'Services', 'Data'];
const ORDERED = ENTRIES.map(e => [WORKSPACE[e[1]] || e[0], ...e.slice(1)]).sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]));

// This only decides what the interface offers; the server checks the role and permission again on every request.
const allowed = (user, permissions, roles) => roles.includes(user.role) && permissions.some(p => (user.permissions || []).includes(p));

function nav(user) {
  const groups = [];
  for (const [section, key, label, icon, , permissions, roles] of ORDERED) {
    if (!allowed(user, permissions, roles)) continue;
    let group = groups.find(g => g.section === section);
    if (!group) { group = { section, items: [] }; groups.push(group); }
    group.items.push({ key, route: key, label, icon });
  }
  return groups;
}

const route = (pattern, menu, screen, permissions, roles) => ({
  pattern, nav: menu, perms: permissions, allow: user => roles.includes(user.role), load: async () => ({ default: screen })
});

const routes = ENTRIES.map(([, key, , , screen, permissions, roles]) => route(key, key, screen, permissions, roles));
routes.push(route('timetable/:id', 'timetable', Timetables, ['timetable.manage', 'timetable.view'], [A]));
routes.push(route('helpdesk/:id', 'helpdesk', StaffTicket, ['helpdesk.manage'], [A, H, C, E]));
routes.push(route('surveys/:id', 'surveys', SurveyResults, ['surveys.manage'], [A, H]));
routes.push(route('placement/:id', 'placement', PlacementApplicants, ['placement.manage'], [A, H]));

// Old bookmarks keep working: each former fee address forwards to its new home.
const LEGACY = { 'fee-structures': 'fees/structures', 'fee-assignments': 'fees/assign', transactions: 'fees/transactions', finance: 'fees/refunds' };
Object.entries(LEGACY).forEach(([from, to]) => routes.push({ pattern: from, redirect: to }));

startApp({
  roles: ADMIN_PAGE ? [A] : [H, C, E],
  nav,
  routes,
  defaultRoute: user => (ADMIN_PAGE ? nav(user).find(g => g.section === 'College')?.items[0]?.route || 'settings' : nav(user)[0]?.items[0]?.route || 'overview')
}).then(ctx => {
  if (!ctx || !(ctx.user.permissions || []).includes('helpdesk.manage')) return;
  // The Helpdesk menu shows how many tickets are waiting, and updates when a student writes.
  const refreshBadge = () => helpdeskApi.waiting().then(r => ctx.shell.setBadge('helpdesk', r.waiting)).catch(() => {});
  refreshBadge();
  ctx.live.always('ticket.updated', refreshBadge);
});
