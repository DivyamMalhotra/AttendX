const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const harness = require('../helpers/testApp');
const { seedCollege, creds } = require('../helpers/fixtures');
const { multipart, file } = require('../helpers/multipart');

/** Hostile input against the real app: operator injection, prototype pollution, oversized and malformed bodies, forged webhooks, path tricks in files. */
let ctx; let M; let admin; let teacher; let student;
const OID = '64b7f0f0f0f0f0f0f0f0f0f0';
before(async () => {
  M = (await harness.start()).models;
  ctx = await seedCollege(M, { code: 'ATK1', students: 2 });
  admin = await harness.login(creds(ctx.college, ctx.hod));
  teacher = await harness.login(creds(ctx.college, ctx.teacher));
  student = await harness.login(creds(ctx.college, ctx.students[0].user));
});
after(() => harness.stop());

test('MongoDB operators in a login body are rejected and never authenticate', async () => {
  const agent = require('supertest').agent(harness.getApp());
  const token = (await agent.get('/api/auth/csrf')).body.data.csrfToken;
  for (const body of [
    { collegeCode: 'ATK1', email: { $ne: null }, password: { $ne: null } },
    { collegeCode: { $ne: '' }, email: 't1@atk1.edu', password: 'x' },
    { collegeCode: 'ATK1', email: 't1@atk1.edu', password: { $gt: '' } },
    { collegeCode: 'ATK1', email: { $regex: '.*' }, password: 'x' }
  ]) {
    const res = await agent.post('/api/auth/login').set('X-CSRF-Token', token).send(body);
    assert.ok([400, 401, 422].includes(res.status), `operator body gave ${res.status}`);
  }
  const forgot = await harness.postPublic('/api/auth/forgot-password', { collegeCode: 'ATK1', email: { $ne: null } });
  assert.ok(forgot.status >= 400 && forgot.status < 500);
});

test('operators and regex in query strings are treated as plain text or refused, never as query operators', async () => {
  const probes = ['/api/admin/students?search[$ne]=zzz', '/api/admin/students?search[$regex]=.*', '/api/admin/students?sectionId[$ne]=1', '/api/admin/audit-log?action[$ne]=x'];
  for (const url of probes) {
    const res = await admin.get(url);
    assert.ok(res.status < 500, `${url} gave ${res.status}`);
  }
  const t0 = Date.now();
  const res = await admin.get(`/api/admin/students?search=${encodeURIComponent('(a+)+$')}${'a'.repeat(3000)}`);
  assert.ok(res.status < 500);
  assert.ok(Date.now() - t0 < 2000, 'a catastrophic regex must not stall the server');
});

test('prototype pollution payloads change nothing', async () => {
  const hostile = '{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}';
  for (const [agent, url, method] of [[admin, '/api/admin/settings', 'patch'], [teacher, '/api/announcements', 'post'], [admin, '/api/admin/sections', 'post']]) {
    const res = await agent.raw[method](url).set('X-CSRF-Token', agent.csrf).set('Content-Type', 'application/json').send(hostile);
    assert.ok(res.status < 500, `${url} gave ${res.status}`);
  }
  assert.equal({}.polluted, undefined);
  assert.equal(Object.prototype.polluted, undefined);
});

test('oversized and malformed bodies give clean client errors, not crashes or stack traces', async () => {
  const big = await admin.post('/api/admin/sections', { name: 'x'.repeat(200_000) });
  assert.equal(big.status, 413);
  const bad = await admin.raw.post('/api/admin/sections').set('X-CSRF-Token', admin.csrf).set('Content-Type', 'application/json').send('{"name": ');
  assert.equal(bad.status, 400);
  assert.ok(!/at .*\.js|node_modules/.test(JSON.stringify(bad.body)));
  const wrongType = await admin.raw.post('/api/admin/sections').set('X-CSRF-Token', admin.csrf).set('Content-Type', 'text/plain').send('name=x');
  assert.ok(wrongType.status >= 400 && wrongType.status < 500);
  const array = await admin.post('/api/admin/sections', [1, 2, 3]);
  assert.ok(array.status >= 400 && array.status < 500);
});

test('a forged or tampered payment webhook never settles anything', async () => {
  const body = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_x', order_id: 'order_x', amount: 1, status: 'captured' } } } });
  const sup = require('supertest');
  for (const sig of [undefined, 'deadbeef', crypto.createHmac('sha256', 'wrong-secret').update(body).digest('hex')]) {
    const req = sup(harness.getApp()).post('/api/fees/webhook').set('Content-Type', 'application/json');
    if (sig) req.set('X-Razorpay-Signature', sig);
    const res = await req.send(body);
    assert.ok(res.status >= 400 && res.status < 500, `forged webhook gave ${res.status}`);
  }
  const garbage = await sup(harness.getApp()).post('/api/fees/webhook').set('Content-Type', 'application/octet-stream').send(Buffer.from([0, 1, 2, 3]));
  assert.ok(garbage.status < 500);
});

test('file routes refuse traversal, unknown kinds and missing files', async () => {
  for (const url of [`/api/files/..%2f..%2fetc%2fpasswd/${OID}`, '/api/files/attachment/..%2f..%2f.env', `/api/files/submission/${OID}/99999`, `/api/files/materials/${OID}/-1`, `/api/files/attachment/${OID}/%00`]) {
    for (const who of [student, teacher, admin]) {
      const res = await who.get(url);
      assert.ok(res.status >= 400 && res.status < 500, `${url} gave ${res.status}`);
    }
  }
});

test('uploads: an honest PDF is accepted; scripts, renamed executables and HTML posing as PDF are refused', async () => {
  const fields = t => ({ subjectId: String(ctx.subjects.ds._id), title: t, instructions: 'Do it.', deadline: new Date(Date.now() + 48 * 3600e3).toISOString(), maxMarks: 20 });
  const post = (t, f) => multipart(teacher, 'post', '/api/faculty/assignments', fields(t), [f]);
  assert.equal((await post('Control', file('brief.pdf'))).status, 201, 'the same request with an honest PDF is accepted');
  for (const [name, f] of [
    ['php', file('../../evil.php', Buffer.from('<?php echo 1;'), 'application/x-php')],
    ['renamed executable', file('notes.pdf', Buffer.from('MZ\u0090\u0000 not a pdf at all'), 'application/pdf')],
    ['double extension', file('report.pdf.exe', Buffer.from('MZ\u0090\u0000'), 'application/octet-stream')],
    ['html as pdf', file('x.pdf', Buffer.from('<html><script>alert(1)</script></html>'), 'application/pdf')]
  ]) {
    const res = await post(name, f);
    assert.ok(res.status === 400 || res.status === 415, `${name} upload gave ${res.status}`);
  }
});

test('responses carry the protective headers and the session cookie is HttpOnly and SameSite', async () => {
  const res = await require('supertest')(harness.getApp()).get('/api/auth/csrf');
  assert.match(res.headers['content-security-policy'], /frame-ancestors 'none'/);
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.equal(res.headers['x-powered-by'], undefined);
  assert.equal(res.headers['cache-control'], 'no-store');
  const cookie = res.headers['set-cookie'].find(c => c.startsWith('attendx.sid='));
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);
});
