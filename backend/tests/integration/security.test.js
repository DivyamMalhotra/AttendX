const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const harness = require('../helpers/testApp');
const { seedCollege, creds, makeStaff, PASSWORD } = require('../helpers/fixtures');
const { installFakeProviders, removeFakeProviders } = require('../helpers/fakes');

/**
 * Security sweep over EVERY route the application registers (discovered from the Express router, so a new route is
 * covered automatically): anonymous callers get 401, no role ever causes a server error, malformed ids give 400/404,
 * and nothing leaks stack traces or secrets.
 */
let ctx; let M; let roles; const OID = '64b7f0f0f0f0f0f0f0f0f0f0';
const PUBLIC = new Set(['GET /api/auth/college', 'GET /api/auth/csrf', 'POST /api/auth/login', 'POST /api/auth/forgot-password', 'POST /api/auth/reset-password']);
// not safe to hit blindly: ends the session, streams forever, writes backup files, or runs jobs
const SKIP = [/\/auth\/logout$/, /\/api\/events\/?$/, /\/system\/backups$/, /\/system\/jobs\/:name\/run$/, /^POST \/api\/fees\/webhook/, /sms-status/];

const { listRoutes } = require('../helpers/routes');
/** A request that never answers is itself a finding (a hung route), so it is reported rather than waited for. */
const within = (p, label, ms = 8000) => Promise.race([p, new Promise(r => setTimeout(() => r({ status: 599, body: { timeout: label } }), ms))]);
const fill = (p, value) => p.replace(/:[A-Za-z]+/g, seg => (/:(kind|name)$/.test(seg) ? 'students' : value));

before(async () => {
  const { models, app } = await harness.start();
  M = models;
  installFakeProviders();
  ctx = await seedCollege(M, { code: 'SEC1', students: 3 });
  const admin = await harness.login(creds(ctx.college, ctx.hod));
  const dept = await admin.post('/api/admin/access/departments', { name: 'Computer Science', code: 'CSE' });
  const deptId = dept.body && dept.body.data && (dept.body.data.id || dept.body.data._id);
  roles = {
    admin,
    teacher: await harness.login(creds(ctx.college, ctx.teacher)),
    student: await harness.login(creds(ctx.college, ctx.students[0].user)),
    hod: await makeStaff({ harness, hod: admin, M, ctx, roleKey: 'hod', email: 'hod2@sec1.edu', departmentIds: deptId ? [deptId] : [] }),
    accounts_clerk: await makeStaff({ harness, hod: admin, M, ctx, roleKey: 'accounts_clerk', email: 'clerk@sec1.edu' }),
    exam_cell: await makeStaff({ harness, hod: admin, M, ctx, roleKey: 'exam_cell', email: 'cell@sec1.edu' })
  };
  const p = await admin.post('/api/admin/mentoring/parents', { name: 'Parent', email: 'parent@sec1.edu', password: PASSWORD, studentId: String(ctx.students[0].profile._id), relationship: 'mother', verificationNote: 'ID checked' });
  await M.User.updateOne({ email: 'parent@sec1.edu' }, { $set: { mustChangePassword: false } });
  roles.parent = await harness.login({ collegeCode: 'SEC1', email: 'parent@sec1.edu', password: PASSWORD });
  void app; void p;
});
after(async () => { removeFakeProviders(); await harness.stop(); });

test('the route list is discovered and covers every area', () => {
  const routes = listRoutes(harness.getApp());
  assert.ok(routes.length > 200, `only ${routes.length} routes found`);
  for (const area of ['/api/auth/', '/api/admin/fees/', '/api/faculty/', '/api/student/', '/api/parent/', '/api/fees/', '/api/files/']) assert.ok(routes.some(r => r.path.startsWith(area)), `no routes under ${area}`);
});

test('anonymous callers get 401 on every protected route (with a valid CSRF token, so it is authentication that refuses)', async () => {
  const request = harness.supertest;
  const agent = require('supertest').agent(harness.getApp());
  const token = (await agent.get('/api/auth/csrf')).body.data.csrfToken;
  const bad = [];
  for (const r of listRoutes(harness.getApp())) {
    const key = `${r.method} ${r.path}`;
    if (PUBLIC.has(key) || SKIP.some(s => s.test(key) || s.test(r.path))) continue;
    const req = agent[r.method.toLowerCase()](fill(r.path, OID)).set('X-CSRF-Token', token);
    const res = await within(Promise.resolve(['POST', 'PUT', 'PATCH'].includes(r.method) ? req.send({}) : req), key);
    if (res.status !== 401) bad.push(`${key} -> ${res.status}`);
  }
  void request;
  assert.deepEqual(bad, [], `routes reachable without signing in:\n${bad.join('\n')}`);
});

test('state-changing requests without a valid CSRF token are refused on every route', async () => {
  const agent = require('supertest').agent(harness.getApp());
  await agent.get('/api/auth/csrf');
  const bad = [];
  for (const r of listRoutes(harness.getApp())) {
    if (r.method === 'GET' || SKIP.some(s => s.test(`${r.method} ${r.path}`) || s.test(r.path))) continue;
    const res = await within(Promise.resolve(agent[r.method.toLowerCase()](fill(r.path, OID)).set('X-CSRF-Token', 'forged-token').send({})), r.path);
    if (res.status !== 403) bad.push(`${r.method} ${r.path} -> ${res.status}`);
  }
  assert.deepEqual(bad, [], bad.join('\n'));
});

test('no role can cause a server error on any route, with an unknown id or with a malformed one', async () => {
  const failures = []; const matrix = {};
  for (const [role, s] of Object.entries(roles).filter(([k]) => !process.env.ONLY_ROLE || k === process.env.ONLY_ROLE)) {
    for (const r of listRoutes(harness.getApp())) {
      const key = `${r.method} ${r.path}`;
      if (SKIP.some(x => x.test(key) || x.test(r.path))) continue;
      for (const id of [OID, 'not-an-object-id']) {
        const url = fill(r.path, id);
        const call = { GET: () => s.get(url), POST: () => s.post(url, {}), PUT: () => s.put(url, {}), PATCH: () => s.patch(url, {}), DELETE: () => s.del(url) }[r.method];
        const t0 = Date.now();
        const res = await within(call(), `${role} ${key}`);
        if (Date.now() - t0 > 1500) fs.appendFileSync(path.join(require('os').tmpdir(), 'attendx-slow.log'), `${Date.now() - t0}ms ${role} ${key} -> ${res.status}
`);
        if (id === OID) (matrix[key] = matrix[key] || {})[role] = res.status;
        if (res.status >= 500) failures.push(`${role} ${key} (${id === OID ? 'unknown id' : 'malformed id'}) -> ${res.status} ${JSON.stringify(res.body).slice(0, 120)}`);
        const text = JSON.stringify(res.body || {});
        if (/stack|node_modules|at .*\(.*\.js/i.test(text)) failures.push(`${role} ${key} leaks internals`);
      }
    }
  }
  fs.writeFileSync(path.join(require('os').tmpdir(), 'attendx-role-matrix.json'), JSON.stringify(matrix, null, 1));
  assert.deepEqual(failures, [], failures.join('\n'));
});

test('a student, parent and teacher never reach administrator, finance or exam-cell routes', async () => {
  const leaks = [];
  for (const role of ['student', 'parent', 'teacher']) {
    for (const r of listRoutes(harness.getApp())) {
      if (!/^\/api\/admin\//.test(r.path)) continue;
      const key = `${r.method} ${r.path}`;
      if (SKIP.some(x => x.test(key) || x.test(r.path))) continue;
      const s = roles[role];
      const url = fill(r.path, OID);
      const res = await within(({ GET: () => s.get(url), POST: () => s.post(url, {}), PUT: () => s.put(url, {}), PATCH: () => s.patch(url, {}), DELETE: () => s.del(url) }[r.method])(), key);
      // teachers may legitimately read a few shared lists; anything that succeeds must be on that short list
      if (res.status < 400) leaks.push(`${role} ${key} -> ${res.status}`);
    }
  }
  assert.deepEqual(leaks, [], leaks.join('\n'));
});
