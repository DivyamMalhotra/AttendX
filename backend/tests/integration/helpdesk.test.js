const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const harness = require('../helpers/testApp');
const { seedCollege, creds, makeStaff } = require('../helpers/fixtures');

let ctx; let M; let admin; let clerk; let examCell; let hod; let hodOther; let s1; let s2; let t1; let ticketId;
const dept = {};

before(async () => {
  const { models } = await harness.start();
  M = models;
  ctx = await seedCollege(M, { code: 'HLP1', students: 2 });
  admin = await harness.login(creds(ctx.college, ctx.hod));
  dept.mine = await M.Department.create({ college: ctx.college._id, name: 'Computer Science', code: 'CSE' });
  dept.other = await M.Department.create({ college: ctx.college._id, name: 'Mechanical', code: 'ME' });
  await M.Section.updateOne({ _id: ctx.section._id }, { $set: { department: dept.mine._id } });
  clerk = await makeStaff({ harness, hod: admin, M, ctx, roleKey: 'accounts_clerk', email: 'clerk@hlp1.edu' });
  examCell = await makeStaff({ harness, hod: admin, M, ctx, roleKey: 'exam_cell', email: 'exam@hlp1.edu' });
  hod = await makeStaff({ harness, hod: admin, M, ctx, roleKey: 'hod', email: 'head@hlp1.edu', departmentIds: [String(dept.mine._id)] });
  hodOther = await makeStaff({ harness, hod: admin, M, ctx, roleKey: 'hod', email: 'head2@hlp1.edu', departmentIds: [String(dept.other._id)] });
  s1 = await harness.login(creds(ctx.college, ctx.students[0].user));
  s2 = await harness.login(creds(ctx.college, ctx.students[1].user));
  t1 = await harness.login(creds(ctx.college, ctx.teacher));
});
after(async () => { await harness.stop(); });

test('a student raises a ticket and sees only their own', async () => {
  const bad = await s1.post('/api/student/helpdesk', { category: 'fees', subject: '', body: 'x' });
  assert.equal(bad.status, 400);
  assert.equal((await s1.post('/api/student/helpdesk', { category: 'nonsense', subject: 'a', body: 'b' })).status, 400);
  const made = await s1.post('/api/student/helpdesk', { category: 'fees', subject: 'Fee shown twice', body: 'My tuition fee appears twice.' });
  assert.equal(made.status, 201);
  ticketId = made.body.data.id;
  assert.equal(made.body.data.number, 1);
  assert.equal(made.body.data.status, 'open');
  assert.equal(made.body.data.messages.length, 1);
  assert.equal((await s1.post('/api/student/helpdesk', { category: 'academic', subject: 'Timetable clash', body: 'Two classes at 9.' })).body.data.number, 2);
  assert.equal((await s1.get('/api/student/helpdesk')).body.data.length, 2);
  assert.equal((await s2.get('/api/student/helpdesk')).body.data.length, 0);
  assert.equal((await s2.get(`/api/student/helpdesk/${ticketId}`)).status, 404, 'another student cannot open it');
  assert.equal((await s2.post(`/api/student/helpdesk/${ticketId}/reply`, { body: 'hi' })).status, 404);
});

test('each ticket reaches only the staff role that owns its category', async () => {
  const ids = async agent => (await agent.get('/api/admin/helpdesk')).body.data.map(t => t.subject).sort();
  assert.deepEqual(await ids(clerk), ['Fee shown twice']);
  assert.deepEqual(await ids(hod), ['Timetable clash']);
  assert.deepEqual(await ids(hodOther), [], 'a HOD of another department sees nothing');
  assert.deepEqual(await ids(examCell), []);
  assert.deepEqual(await ids(admin), ['Fee shown twice', 'Timetable clash']);
  assert.equal((await examCell.get(`/api/admin/helpdesk/${ticketId}`)).status, 404);
  assert.equal((await hodOther.get(`/api/admin/helpdesk/${ticketId}`)).status, 404);
  assert.equal((await clerk.get(`/api/admin/helpdesk/${ticketId}`)).status, 200);
  assert.equal((await t1.get('/api/admin/helpdesk')).status, 403, 'teachers have no helpdesk inbox');
  assert.equal((await s1.get('/api/admin/helpdesk')).status, 403);
  assert.equal((await clerk.get('/api/admin/helpdesk/waiting')).body.data.waiting, 1);
});

test('a staff reply moves the ticket on and tells the student at once', async () => {
  const before = await M.Notification.countDocuments({ user: ctx.students[0].user._id, type: 'helpdesk' });
  const events = await M.LiveEvent.countDocuments({ user: ctx.students[0].user._id, type: 'ticket.updated' });
  const res = await clerk.post(`/api/admin/helpdesk/${ticketId}/reply`, { body: 'We removed the duplicate charge.' });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.status, 'in_progress');
  assert.equal(res.body.data.messages[1].from, 'staff');
  assert.equal(await M.Notification.countDocuments({ user: ctx.students[0].user._id, type: 'helpdesk' }), before + 1);
  assert.equal(await M.LiveEvent.countDocuments({ user: ctx.students[0].user._id, type: 'ticket.updated' }), events + 1);
  const note = (await s1.get('/api/student/notifications')).body.data.find(n => n.type === 'helpdesk');
  assert.match(note.message, /duplicate charge/);
  const mine = (await s1.get('/api/student/helpdesk')).body.data.find(t => t.id === ticketId);
  assert.equal(mine.lastFromStudent, false);
});

test('staff resolve the ticket; a student reply reopens it; a closed ticket stays closed', async () => {
  assert.equal((await clerk.post(`/api/admin/helpdesk/${ticketId}/status`, { status: 'bogus' })).status, 400);
  const done = await clerk.post(`/api/admin/helpdesk/${ticketId}/status`, { status: 'resolved' });
  assert.equal(done.body.data.status, 'resolved');
  assert.ok(done.body.data.resolvedAt);
  assert.ok((await M.AuditLog.countDocuments({ action: 'helpdesk.status' })) >= 1);
  const again = await s1.post(`/api/student/helpdesk/${ticketId}/reply`, { body: 'Still charged on my card.' });
  assert.equal(again.body.data.status, 'open');
  assert.equal(again.body.data.resolvedAt, null);
  const closed = await s1.post(`/api/student/helpdesk/${ticketId}/close`);
  assert.equal(closed.body.data.status, 'closed');
  const late = await s1.post(`/api/student/helpdesk/${ticketId}/reply`, { body: 'one more' });
  assert.equal(late.status, 409);
  assert.equal(late.body.error.code, 'TICKET_CLOSED');
  assert.equal((await clerk.post(`/api/admin/helpdesk/${ticketId}/status`, { status: 'open' })).status, 409);
});

test('the inbox hides closed tickets by default, filters and counts', async () => {
  assert.equal((await clerk.get('/api/admin/helpdesk')).body.data.length, 0);
  const all = await clerk.get('/api/admin/helpdesk?status=all');
  assert.equal(all.body.data.length, 1);
  assert.equal(all.body.meta.counts.closed, 1);
  assert.equal((await hod.get('/api/admin/helpdesk?q=clash')).body.data.length, 1);
  assert.equal((await hod.get('/api/admin/helpdesk?q=zzz')).body.data.length, 0);
  assert.equal((await admin.get('/api/admin/helpdesk?category=academic')).body.data.length, 1);
});
