/** Which dashboard each role opens after signing in. */
const DASHBOARDS = {
  admin: 'admin.html',
  hod: 'hod.html',
  accounts_clerk: 'hod.html',
  exam_cell: 'hod.html',
  teacher: 'teacher.html',
  student: 'student.html',
  parent: 'parent.html'
};

export const dashboardFor = role => DASHBOARDS[role] || 'index.html';
