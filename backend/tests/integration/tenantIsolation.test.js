const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const harness = require('../helpers/testApp');
const { seedCollege, creds } = require('../helpers/fixtures');

/**
 * Two colleges in one database. A Teacher, Student and Administrator of college B try every route that takes an id
 * with the id of every kind of record that belongs to college A. Nothing of A's may ever be readable or changeable.
 */
let A; let B; let M; let pool; let actors;
const SKIP = [/\/auth\/logout$/, /\/api\/events\/?$/, /\/system\/backups$/, /\/system\/jobs\/:name\/run$/, /\/api\/fees\/webhook/, /sms-status/];

const { listRoutes } = require('../helpers/routes');
/** A 2xx that carries nothing (an empty list, or a bare acknowledgement of an update that matched no record) exposes nothing. */
const isEmpty = body => { const d = body && body.data; return d == null || (Array.isArray(d) && !d.length) || (typeof d === 'object' && Object.keys(d).every(k => ['ok', 'updated', 'count'].includes(k) && (d[k] === true || d[k] === 0))); };
const digest = async () => { const out = {}; for (const [n, m] of Object.entries(M)) if (m.schema && m.schema.path('college')) out[n] = JSON.stringify(await m.find({ college: A.college._id }).sort({ _id: 1 }).lean()); return out; };
let before0;
const within = (p, label) => Promise.race([p, new Promise(r => setTimeout(() => r({ status: 599, body: { timeout: label } }), 8000))]);

before(async () => {
  M = (await harness.start()).models;
  A = await seedCollege(M, { code: 'TNA1', students: 3 });
  B = await seedCollege(M, { code: 'TNB1', students: 2 });
  // give college A a spread of records: a ticket, an assignment, an exam with marks, a class with attendance, an announcement
  const aStudent = await harness.login(creds(A.college, A.students[0].user));
  const aTeacher = await harness.login(creds(A.college, A.teacher));
  const aAdmin = await harness.login(creds(A.college, A.hod));
  await aStudent.post('/api/student/helpdesk', { category: 'fees', subject: 'Fee shown twice', body: 'My tuition fee appears twice.' });
  const { multipart, file } = require('../helpers/multipart');
  await multipart(aTeacher, 'post', '/api/faculty/assignments', { subjectId: String(A.subjects.ds._id), title: 'Lab 1', instructions: 'Do it.', deadline: new Date(Date.now() + 48 * 3600e3).toISOString(), maxMarks: 20 }, [file('brief.pdf')]);
  await multipart(aAdmin, 'post', '/api/announcements', { title: 'Notice', body: 'Closed Monday.', audience: { all: true } }, []);
  const exam = await M.Exam.create({ college: A.college._id, name: 'Mid', type: 'internal', academicSession: A.academicSession._id, semesterNumber: 3, section: A.section._id, subject: A.subjects.ds._id, date: '2026-03-01', maxMarks: 100, passMarks: 40, status: 'published' });
  await M.MarksEntry.create({ college: A.college._id, exam: exam._id, student: A.students[0].profile._id, marks: 70 });
  const cls = await M.ClassSession.create({ college: A.college._id, subject: A.subjects.ds._id, section: A.section._id, teacher: A.teacher._id, date: '2026-03-01', slot: '09:00-10:00', status: 'submitted' });
  await M.Attendance.create({ college: A.college._id, classSession: cls._id, student: A.students[0].profile._id, subject: A.subjects.ds._id, section: A.section._id, date: '2026-03-01', status: 'P' });
  // one record of every kind that belongs to college A (users and students included)
  pool = [];
  for (const [name, model] of Object.entries(M)) {
    if (!model.schema || !model.schema.path('college')) continue;
    const docs = await model.find({ college: A.college._id }).limit(2).select('_id').lean();
    for (const d of docs) pool.push({ model: name, id: String(d._id) });
  }
  before0 = await digest();
  const bAdmin = await harness.login(creds(B.college, B.hod));
  actors = {
    admin: bAdmin,
    teacher: await harness.login(creds(B.college, B.teacher)),
    student: await harness.login(creds(B.college, B.students[0].user))
  };
});
after(() => harness.stop());

test('college B can read or change nothing that belongs to college A, through any route, with any kind of A record id', async () => {
  const routes = listRoutes(harness.getApp()).filter(r => /:(?!kind|name)[A-Za-z]+/.test(r.path) && !SKIP.some(s => s.test(r.path)));
  assert.ok(routes.length > 60 && pool.length > 14, `routes ${routes.length}, pool ${pool.length}`);
  const leaks = []; const errors = [];
  for (const [role, s] of Object.entries(actors)) {
    for (const r of routes) {
      for (const p of pool) {
        const url = r.path.replace(/:[A-Za-z]+/g, seg => (/:(kind|name)$/.test(seg) ? 'students' : p.id));
        const call = { GET: () => s.get(url), POST: () => s.post(url, {}), PUT: () => s.put(url, {}), PATCH: () => s.patch(url, {}), DELETE: () => s.del(url) }[r.method];
        const res = await within(call(), `${role} ${r.method} ${r.path}`);
        if (res.status >= 500) errors.push(`${role} ${r.method} ${r.path} [${p.model}] -> ${res.status}`);
        else if (res.status >= 200 && res.status < 300 && !isEmpty(res.body)) leaks.push(`${role} ${r.method} ${r.path} [${p.model}] -> ${res.status} ${JSON.stringify(res.body).slice(0, 100)}`);
      }
    }
  }
  assert.deepEqual(errors, [], errors.slice(0, 30).join('\n'));
  assert.deepEqual(leaks, [], leaks.slice(0, 40).join('\n'));
});

test("college A's records are byte-for-byte unchanged after the attack", async () => {
  const after0 = await digest();
  const changed = Object.keys(before0).filter(k => before0[k] !== after0[k]);
  assert.deepEqual(changed, [], `records changed in: ${changed.join(', ')}`);
});
