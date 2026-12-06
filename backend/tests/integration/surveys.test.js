const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const harness = require('../helpers/testApp');
const { seedCollege, creds, makeStaff } = require('../helpers/fixtures');
const { todayISO, addDays } = require('../../src/utils/dates');

let ctx; let M; let admin; let hod; let hodOther; let clerk; let t1; let roundId; const students = [];
const today = todayISO('Asia/Kolkata');
const good = [5, 4, 5, 4];

before(async () => {
  const { models } = await harness.start();
  M = models;
  ctx = await seedCollege(M, { code: 'SRV1', students: 4 });
  admin = await harness.login(creds(ctx.college, ctx.hod));
  const mine = await M.Department.create({ college: ctx.college._id, name: 'Computer Science', code: 'CSE' });
  const other = await M.Department.create({ college: ctx.college._id, name: 'Mechanical', code: 'ME' });
  await M.Section.updateOne({ _id: ctx.section._id }, { $set: { department: mine._id } });
  hod = await makeStaff({ harness, hod: admin, M, ctx, roleKey: 'hod', email: 'head@srv1.edu', departmentIds: [String(mine._id)] });
  hodOther = await makeStaff({ harness, hod: admin, M, ctx, roleKey: 'hod', email: 'head2@srv1.edu', departmentIds: [String(other._id)] });
  clerk = await makeStaff({ harness, hod: admin, M, ctx, roleKey: 'accounts_clerk', email: 'clerk@srv1.edu' });
  t1 = await harness.login(creds(ctx.college, ctx.teacher));
  for (const s of ctx.students) students.push(await harness.login(creds(ctx.college, s.user)));
});
after(async () => { await harness.stop(); });

const ds = () => String(ctx.subjects.ds._id);
const os = () => String(ctx.subjects.os._id);

test('a HOD opens a survey for a section of their own department only', async () => {
  const body = { title: 'Mid-semester feedback', sectionId: String(ctx.section._id), closesOn: addDays(today, 7) };
  assert.equal((await hodOther.post('/api/admin/surveys', body)).status, 403, 'another department');
  assert.equal((await clerk.post('/api/admin/surveys', body)).status, 403, 'not a survey role');
  assert.equal((await t1.get('/api/admin/surveys')).status, 403);
  assert.equal((await hod.post('/api/admin/surveys', { ...body, closesOn: addDays(today, -1) })).status, 400, 'past date');
  const res = await hod.post('/api/admin/surveys', body);
  assert.equal(res.status, 201);
  roundId = res.body.data.id;
  assert.deepEqual((await hod.get('/api/admin/surveys/sections')).body.data.map(x => x.id), [String(ctx.section._id)]);
  assert.deepEqual((await hodOther.get('/api/admin/surveys/sections')).body.data, [], 'only sections of their own department');
  assert.equal((await hod.get('/api/admin/surveys')).body.data.length, 1);
  assert.equal((await hodOther.get('/api/admin/surveys')).body.data.length, 0);
  assert.equal((await admin.get('/api/admin/surveys')).body.data.length, 1);
  assert.equal((await hodOther.get(`/api/admin/surveys/${roundId}/summary`)).status, 404);
});

test('students see the open survey and can answer each subject once', async () => {
  const open = (await students[0].get('/api/student/surveys')).body.data;
  assert.equal(open.questions.length, 4);
  assert.equal(open.rounds.length, 1);
  assert.deepEqual(open.rounds[0].subjects.map(s => s.name).sort(), ['Data Structures', 'Operating Systems']);

  const url = `/api/student/surveys/${roundId}/subjects/${ds()}`;
  assert.equal((await students[0].post(url, { ratings: [5, 5, 5] })).status, 400, 'all four questions');
  assert.equal((await students[0].post(url, { ratings: [5, 5, 5, 6] })).status, 400, 'ratings are 1 to 5');
  assert.equal((await students[0].post(url, { ratings: good, comment: 'Very clear lectures' })).status, 201);
  const again = await students[0].post(url, { ratings: [1, 1, 1, 1] });
  assert.equal(again.status, 409);
  assert.equal(again.body.error.code, 'ALREADY_SUBMITTED');
  const after = (await students[0].get('/api/student/surveys')).body.data.rounds[0].subjects;
  assert.equal(after.find(s => s.name === 'Data Structures').answered, true);
  assert.equal(after.find(s => s.name === 'Operating Systems').answered, false);
  assert.equal((await students[0].post(`/api/student/surveys/${roundId}/subjects/${'a'.repeat(24)}`, { ratings: good })).status, 404);
});

test('responses are anonymous: nothing stored links an answer to a student', async () => {
  const stored = await M.SurveyResponse.findOne({ round: roundId }).lean();
  assert.deepEqual(Object.keys(stored).sort(), ['__v', '_id', 'college', 'comment', 'ratings', 'round', 'subject', 'teacher'].sort());
  const receipt = await M.SurveyReceipt.findOne({ round: roundId }).lean();
  assert.equal(String(receipt.student), String(ctx.students[0].profile._id));
  assert.equal(Object.keys(receipt).includes('ratings'), false);
  assert.equal(Object.keys(receipt).includes('createdAt'), false, 'no time to match against the answer');
});

test('comments stay hidden until enough students have answered', async () => {
  const sum1 = (await hod.get(`/api/admin/surveys/${roundId}/summary`)).body.data;
  const row1 = sum1.subjects.find(s => s.subject === 'Data Structures');
  assert.equal(row1.responses, 1);
  assert.equal(row1.commentsHidden, true);
  assert.deepEqual(row1.comments, []);
  assert.equal(row1.overall, 4.5);

  await students[1].post(`/api/student/surveys/${roundId}/subjects/${ds()}`, { ratings: [3, 3, 3, 3], comment: 'Too fast sometimes' });
  await students[2].post(`/api/student/surveys/${roundId}/subjects/${ds()}`, { ratings: [4, 4, 4, 4] });
  const sum = (await hod.get(`/api/admin/surveys/${roundId}/summary`)).body.data;
  const row = sum.subjects.find(s => s.subject === 'Data Structures');
  assert.equal(row.responses, 3);
  assert.equal(row.responseRate, 75);
  assert.equal(row.commentsHidden, false);
  assert.deepEqual(row.comments.sort(), ['Too fast sometimes', 'Very clear lectures']);
  assert.deepEqual(row.perQuestion.map(q => q.average), [4, 3.7, 4, 3.7]);
  assert.equal(row.overall, 3.8);
  assert.equal(row.distribution.reduce((a, b) => a + b, 0), 12);
  assert.equal(row.teacher, 'Prof One');
  assert.equal(sum.subjects.find(s => s.subject === 'Operating Systems').responses, 0);
  assert.equal(JSON.stringify(sum).includes(String(ctx.students[0].profile._id)), false, 'no student id anywhere in the summary');
});

test('a closed survey rejects answers and disappears from the student list', async () => {
  assert.equal((await hodOther.post(`/api/admin/surveys/${roundId}/close`)).status, 404);
  assert.equal((await hod.post(`/api/admin/surveys/${roundId}/close`)).status, 200);
  const res = await students[3].post(`/api/student/surveys/${roundId}/subjects/${os()}`, { ratings: good });
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, 'SURVEY_CLOSED');
  assert.equal((await students[3].get('/api/student/surveys')).body.data.rounds.length, 0);
  assert.equal((await hod.get('/api/admin/surveys')).body.data[0].closed, true);
  assert.equal(await M.SurveyReceipt.countDocuments({ round: roundId, student: ctx.students[3].profile._id }), 0, 'nothing is recorded for a rejected answer');
});
