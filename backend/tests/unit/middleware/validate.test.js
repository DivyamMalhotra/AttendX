const { test } = require('node:test');
const assert = require('node:assert/strict');
const { z } = require('zod');

const validate = require('../../../src/middleware/validate');

test('valid body is parsed and unknown fields are removed', () => {
  const req = {
    body: { name: 'Bhaskar', age: 21, role: 'admin' },
    query: {},
    params: {}
  };

  let error;
  let called = false;

  validate({
    body: z.object({
      name: z.string(),
      age: z.number()
    })
  })(req, {}, err => {
    error = err;
    called = true;
  });

  assert.equal(called, true);
  assert.equal(error, undefined);
  assert.deepEqual(req.body, { name: 'Bhaskar', age: 21 });
});

test('invalid body returns a validation error', () => {
  const req = {
    body: { name: 123 },
    query: {},
    params: {}
  };

  let error;

  validate({
    body: z.object({ name: z.string() })
  })(req, {}, err => {
    error = err;
  });

  assert.ok(error);
  assert.equal(error.status, 400);
  assert.equal(error.code, 'VALIDATION_ERROR');
});

test('missing query schema creates an empty validatedQuery', () => {
  const req = {
    body: {},
    query: {},
    params: {}
  };

  validate()(req, {}, err => {
    assert.equal(err, undefined);
  });

  assert.deepEqual(req.validatedQuery, {});
});
