const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const harness = require('../helpers/testApp');
const { seedCollege, creds, makeStaff } = require('../helpers/fixtures');
const { todayISO, addDays } = require('../../src/utils/dates');

let ctx; let M; let admin; let hod; let hodOther; let clerk; let s1; let s2; let t1; let openingId; let appId; let mineDept; let otherDept;
const today = todayISO('Asia/Kolkata');

before(async () => {
  const { models } = await harness.start();
  M = models;
  ctx = await seedCollege(M, { code: 'PLC1', students: 2 });
  admin = await harness.login(creds(ctx.college, ctx.hod));
  mineDept = await M.Department.create({ college: ctx.college._id, name: 'Computer Science', code: 'CSE' });
  otherDept = await M.Department.create({ college: ctx.college._id, name: 'Mechanical', code: 'ME' });
  await M.Section.updateOne({ _id: ctx.section._id }, { $set: { department: mineDept._id } });
  hod = await makeStaff({ harness, hod: admin, M, ctx, roleKey: 'hod', email: 'head@plc1.edu', departmentIds: [String(mineDept._id)] });
  hodOther = await makeStaff({ harness, hod: admin, M, ctx, roleKey: 'hod', email: 'head2@plc1.edu', departmentIds: [String(otherDept._id)] });
  clerk = await makeStaff({ harness, hod: admin, M, ctx, roleKey: 'accounts_clerk', email: 'clerk@plc1.edu' });
  t1 = await harness.login(creds(ctx.college, ctx.teacher));
  s1 = await harness.login(creds(ctx.college, ctx.students[0].user));
  s2 = await harness.login(creds(ctx.college, ctx.students[1].user));

  // Student 1 attended 8 of 10 classes (80%); student 2 attended 5 of 10 (50%).
  const mark = async (student, i, status) => {
    const date = addDays(today, -1 - i);
    let session = await M.ClassSession.findOne({ subject: ctx.subjects.ds._id, date, slot: 'past' });
    if (!session) session = await M.ClassSession.create({ college: ctx.college._id, subject: ctx.subjects.ds._id, section: ctx.section._id, date, slot: 'past' });
    await M.Attendance.create({ college: ctx.college._id, classSession: session._id, student: student.profile._id, subject: ctx.subjects.ds._id, section: ctx.section._id, date, status });
  };
  for (let i = 0; i < 10; i += 1) { await mark(ctx.students[0], i, i < 8 ? 'P' : 'A'); await mark(ctx.students[1], i, i < 5 ? 'P' : 'A'); }
});
after(async () => { await harness.stop(); });

const opening = (over = {}) => ({ company: 'Acme Tech', title: 'Software Engineer', deadline: addDays(today, 10), minAttendance: 75, ...over });

test('staff post openings; only placement staff can, and a HOD is kept to their own departments', async () => {
  assert.equal((await clerk.post('/api/admin/placement', opening())).status, 403);
  assert.equal((await t1.get('/api/admin/placement')).status, 403);
  assert.equal((await s1.get('/api/admin/placement')).status, 403);
  assert.equal((await admin.post('/api/admin/placement', opening({ deadline: addDays(today, -1) }))).status, 400);
  assert.equal((await admin.post('/api/admin/placement', opening({ minAttendance: 120 }))).status, 400);
  assert.equal((await hod.post('/api/admin/placement', opening({ departmentIds: [String(otherDept._id)] }))).status, 403, 'not their department');
  const res = await hod.post('/api/admin/placement', opening());
  assert.equal(res.status, 201);
  openingId = res.body.data.id;
  const saved = await M.PlacementOpening.findById(openingId).lean();
  assert.deepEqual(saved.departments.map(String), [String(mineDept._id)], 'a HOD post defaults to their own department');
  assert.deepEqual((await hod.get('/api/admin/placement/departments')).body.data.map(d => d.name), ['Computer Science']);
  assert.equal((await admin.get('/api/admin/placement/departments')).body.data.length, 2);
  assert.equal((await hod.get('/api/admin/placement')).body.data.length, 1);
  assert.equal((await hodOther.get('/api/admin/placement')).body.data.length, 0, 'another department does not see it');
  assert.equal((await hodOther.post(`/api/admin/placement/${openingId}/close`)).status, 404);
  assert.equal((await admin.get('/api/admin/placement')).body.data.length, 1);
});

test('a student sees why they cannot apply, and applies only when eligible', async () => {
  const seen = (await s2.get('/api/student/placement')).body.data[0];
  assert.equal(seen.eligible, false);
  assert.match(seen.reasons[0], /75% attendance; yours is 50/);
  const refused = await s2.post(`/api/student/placement/${openingId}/apply`, {});
  assert.equal(refused.status, 409);
  assert.equal(refused.body.error.code, 'NOT_ELIGIBLE');
  assert.equal(await M.PlacementApplication.countDocuments({ student: ctx.students[1].profile._id }), 0);

  const ok = (await s1.get('/api/student/placement')).body.data[0];
  assert.equal(ok.eligible, true);
  const applied = await s1.post(`/api/student/placement/${openingId}/apply`, { note: 'Keen on this role' });
  assert.equal(applied.status, 201);
  appId = applied.body.data.id;
  const dup = await s1.post(`/api/student/placement/${openingId}/apply`, {});
  assert.equal(dup.status, 409);
  assert.equal(dup.body.error.code, 'ALREADY_APPLIED');
});

test('a department restriction keeps other departments out', async () => {
  const res = await admin.post('/api/admin/placement', opening({ company: 'Gearworks', minAttendance: 0, departmentIds: [String(otherDept._id)] }));
  const list = (await s1.get('/api/student/placement')).body.data;
  const mech = list.find(o => o.company === 'Gearworks');
  assert.equal(mech.eligible, false);
  assert.match(mech.reasons[0], /department/);
  assert.equal((await s1.post(`/api/student/placement/${res.body.data.id}/apply`, {})).status, 409);
});

test('the applicant list is scoped, and status moves follow the allowed steps and notify the student', async () => {
  const list = (await hod.get(`/api/admin/placement/${openingId}/applicants`)).body.data;
  assert.equal(list.applicants.length, 1);
  assert.equal(list.applicants[0].rollNo, ctx.students[0].profile.rollNo);
  assert.deepEqual(list.applicants[0].next, ['shortlisted', 'rejected']);
  assert.equal((await hodOther.get(`/api/admin/placement/${openingId}/applicants`)).status, 404);

  const skip = await hod.post(`/api/admin/placement/applications/${appId}/status`, { status: 'selected' });
  assert.equal(skip.status, 409, 'cannot jump from applied to selected');
  assert.equal(skip.body.error.code, 'BAD_TRANSITION');
  assert.equal((await hodOther.post(`/api/admin/placement/applications/${appId}/status`, { status: 'shortlisted' })).status, 404);
  assert.equal((await hod.post(`/api/admin/placement/applications/${appId}/status`, { status: 'shortlisted', note: 'Round 1 on Monday' })).status, 200);
  assert.equal((await hod.post(`/api/admin/placement/applications/${appId}/status`, { status: 'interview' })).status, 200);
  assert.equal((await admin.post(`/api/admin/placement/applications/${appId}/status`, { status: 'selected' })).status, 200);
  assert.equal((await hod.post(`/api/admin/placement/applications/${appId}/status`, { status: 'rejected' })).status, 409, 'selected is final');

  const notes = (await s1.get('/api/student/notifications')).body.data.filter(n => n.type === 'placement');
  assert.equal(notes.length, 3);
  assert.ok(notes.some(n => /Round 1 on Monday/.test(n.message)));
  const mine = (await s1.get('/api/student/placement/applications')).body.data[0];
  assert.equal(mine.status, 'selected');
  assert.deepEqual(mine.history.map(h => h.status), ['applied', 'shortlisted', 'interview', 'selected']);
  assert.equal(mine.canWithdraw, false);
});

test('a closed opening takes no more applications, and a student can withdraw', async () => {
  const second = (await admin.post('/api/admin/placement', opening({ company: 'Orbit', minAttendance: 0 }))).body.data.id;
  const app = (await s1.post(`/api/student/placement/${second}/apply`, {})).body.data.id;
  assert.equal((await s1.post(`/api/student/placement/applications/${app}/withdraw`)).body.data.status, 'withdrawn');
  assert.equal((await s1.post(`/api/student/placement/applications/${app}/withdraw`)).status, 409);
  assert.equal((await s2.post(`/api/student/placement/applications/${app}/withdraw`)).status, 404, "not another student's application");
  assert.equal((await admin.post(`/api/admin/placement/${second}/close`)).body.data.status, 'closed');
  const refused = await s2.post(`/api/student/placement/${second}/apply`, {});
  assert.equal(refused.status, 409);
  assert.match(refused.body.error.message, /closed/);
  assert.equal((await admin.post(`/api/admin/placement/${second}/reopen`)).body.data.status, 'open');
  // a student who applied still sees a closed opening; others do not
  await admin.post(`/api/admin/placement/${second}/close`);
  assert.ok((await s1.get('/api/student/placement')).body.data.some(o => o.company === 'Orbit'));
  assert.ok(!(await s2.get('/api/student/placement')).body.data.some(o => o.company === 'Orbit'));
});
