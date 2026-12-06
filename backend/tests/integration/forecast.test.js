const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const harness = require('../helpers/testApp');
const { seedCollege, creds } = require('../helpers/fixtures');
const { todayISO, addDays } = require('../../src/utils/dates');

let ctx; let M; let s1; let t1; let hod;
const today = todayISO('Asia/Kolkata');
const weekday = iso => new Date(`${iso}T00:00:00Z`).getUTCDay() || 7;

/** Writes `count` past classes of a subject, each with one attendance mark for the student. */
async function record(student, subject, count, statusAt) {
  for (let i = 0; i < count; i += 1) {
    const date = addDays(today, -1 - i);
    let session = await M.ClassSession.findOne({ subject: subject._id, date, slot: 'past' });
    if (!session) session = await M.ClassSession.create({ college: ctx.college._id, subject: subject._id, section: ctx.section._id, date, slot: 'past' });
    await M.Attendance.create({ college: ctx.college._id, classSession: session._id, student: student.profile._id, subject: subject._id, section: ctx.section._id, date, status: statusAt(i) });
  }
}

before(async () => {
  const { models } = await harness.start();
  M = models;
  ctx = await seedCollege(M, { code: 'FCT1', students: 2 });
  s1 = await harness.login(creds(ctx.college, ctx.students[0].user));
  t1 = await harness.login(creds(ctx.college, ctx.teacher));
  hod = await harness.login(creds(ctx.college, ctx.hod));

  // A timetable in force with Data Structures every day, and Operating Systems every day too.
  const tt = await M.Timetable.create({ college: ctx.college._id, section: ctx.section._id, academicSession: ctx.academicSession._id, version: 1, status: 'approved', effectiveFrom: addDays(today, -30) });
  const entries = [];
  for (let day = 1; day <= 7; day += 1) {
    entries.push({ college: ctx.college._id, timetable: tt._id, section: ctx.section._id, subject: ctx.subjects.ds._id, teacher: ctx.teacher._id, dayOfWeek: day, startTime: '09:00', endTime: '10:00' });
    entries.push({ college: ctx.college._id, timetable: tt._id, section: ctx.section._id, subject: ctx.subjects.os._id, teacher: ctx.teacher2._id, dayOfWeek: day, startTime: '10:00', endTime: '11:00' });
  }
  await M.TimetableEntry.insertMany(entries);

  // Student 1: Data Structures 9 of 10 (can skip), Operating Systems 15 of 20 (exactly 75%, cannot skip).
  await record(ctx.students[0], ctx.subjects.ds, 10, i => i === 0 ? 'A' : 'P');
  await record(ctx.students[0], ctx.subjects.os, 20, i => i < 5 ? 'A' : 'P');
});
after(async () => { await harness.stop(); });

test('the forecast says which subjects can be missed and which must be attended', async () => {
  const res = await s1.get('/api/student/forecast');
  assert.equal(res.status, 200);
  const f = res.body.data;
  const ds = f.subjects.find(s => s.subject === 'Data Structures');
  const os = f.subjects.find(s => s.subject === 'Operating Systems');
  assert.equal(os.verdict, 'must_attend', 'exactly at 75% leaves no room for a miss');
  assert.equal(os.canSkip, 0);
  assert.equal(os.maxMisses, 0);
  assert.ok(['safe', 'careful'].includes(ds.verdict));
  assert.ok(ds.canSkip >= 1);
  assert.ok(ds.maxMisses <= ds.coming);
  assert.ok(ds.ifAllMissed <= ds.percentage && ds.ifAllAttended >= ds.percentage);
  assert.equal(f.horizonDays, 14);
  assert.equal(f.days.length, 14, 'a class every day for 14 days');
  assert.ok(f.days.every(d => d.date > today && d.classes.length === 2));
  const day = f.days[0];
  assert.equal(day.classes.find(c => c.subject === 'Operating Systems').advice, 'must');
  assert.equal(day.classes.find(c => c.subject === 'Data Structures').advice, 'optional');
  assert.equal(day.canMissDay, false, 'a day with a must-attend class cannot be skipped');
  assert.equal(f.trend.length, 8);
});

test('a subject below the threshold is marked "recover" and says whether it can be recovered', async () => {
  const s2 = await harness.login(creds(ctx.college, ctx.students[1].user));
  await record(ctx.students[1], ctx.subjects.ds, 10, i => i < 6 ? 'A' : 'P');
  const ds = (await s2.get('/api/student/forecast')).body.data.subjects.find(s => s.subject === 'Data Structures');
  assert.equal(ds.verdict, 'recover');
  assert.equal(ds.belowThreshold, true);
  assert.ok(ds.classesNeeded > 0);
  assert.equal(ds.recoverable, ds.classesNeeded <= ds.coming);
  assert.equal(ds.maxMisses, 0);
});

test('a cancelled class is not counted among the coming classes', async () => {
  const date = addDays(today, 3);
  await M.ClassSession.create({ college: ctx.college._id, section: ctx.section._id, subject: ctx.subjects.ds._id, teacher: ctx.teacher._id, date, slot: '9:00 AM – 10:00 AM', startTime: '09:00', endTime: '10:00', status: 'cancelled', cancelReason: 'Holiday' }).catch(e => { throw e; });
  const f = (await s1.get('/api/student/forecast')).body.data;
  const d = f.days.find(x => x.date === date);
  assert.ok(!d.classes.some(c => c.subject === 'Data Structures'));
  assert.ok(d.classes.some(c => c.subject === 'Operating Systems'));
  assert.equal(weekday(date) >= 1, true);
});

test('only students get a forecast; a teacher gets insights for their own subjects', async () => {
  assert.equal((await t1.get('/api/student/forecast')).status, 403);
  assert.equal((await s1.get('/api/faculty/insights')).status, 403);
  const res = await t1.get('/api/faculty/insights');
  assert.equal(res.status, 200);
  const subject = res.body.data.subjects.find(s => s.subject === 'Data Structures');
  assert.equal(subject.students, 2);
  assert.ok(subject.shortage >= 1, 'student 2 is below 75% in this subject');
  assert.equal(res.body.data.subjects.some(s => s.subject === 'Operating Systems'), false, 'only subjects this teacher teaches');
  assert.equal(res.body.data.trend.length, 8);
  assert.equal((await hod.get('/api/faculty/insights')).status, 200);
});
