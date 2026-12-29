const { test } = require('node:test');
const assert = require('node:assert/strict');
const User = require('../models/User');
const Codes = require('../models/SignupCode');
const { requestCode, register } = require('../controllers/authController');
const { mailer } = require('../services/signupMail');
const service = require('../services/signupCode');
process.env.JWT_SECRET = 'test-only-signing-key';
const form = { email: 'Example@example.org', name: 'Example', password: 'example long password' };

function response() {
  return {
    status(n) { this.statusCode = n; return this; },
    json(body) { this.body = body; },
  };
}

test('rejects malformed recipients and missing mail configuration', async () => {
  assert.equal(mailer({}), null);
  const res = response();
  await requestCode({ body: { email: 'x@example.org,y@example.org' } }, res);
  assert.equal(res.statusCode, 400);
});

test('registration cannot issue a session without a verified code', async t => {
  const create = t.mock.method(User, 'create', async fields => new User(fields));
  t.mock.method(User, 'exists', async () => false);
  t.mock.method(Codes, 'findOneAndUpdate', async () => null);
  for (const code of [undefined, 123456, '111111']) {
    const res = response();
    await register({ body: { ...form, code } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.token, undefined);
  }
  assert.equal(create.mock.callCount(), 0);
});

test('signup code is stored as a digest, bound to the email and consumed before account creation', async t => {
  let challenge, code;
  t.mock.method(Codes, 'updateOne', async (query, update) => {
    if (Array.isArray(update)) challenge = update[0].$set;
    else {
      assert.equal(query.nonce, challenge.nonce);
      challenge = null;
    }
    return { modifiedCount: 1 };
  });
  t.mock.method(Codes, 'findOneAndUpdate', async () => challenge);
  t.mock.method(User, 'exists', async () => false);
  t.mock.method(User, 'create', async fields => {
    assert.equal(challenge, null);
    assert.ok(fields.emailVerifiedAt instanceof Date);
    return new User(fields);
  });
  await service.issue(form.email.toLowerCase(), async (to, otp) => { code = otp; });
  assert.match(code, /^\d{6}$/);
  assert.match(challenge.digest, /^[a-f0-9]{64}$/);
  assert.equal(await service.consume('different@example.org', code), false);
  const res = response();
  await register({ body: { ...form, code, role: 'admin' } }, res);
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.role, 'user');
  assert.ok(res.body.token);
  assert.equal(await service.consume(form.email.toLowerCase(), code), false);
});

test('reset codes cannot be used for signup or a different session version', async t => {
  let challenge;
  t.mock.method(Codes, 'updateOne', async (query, update) => {
    if (Array.isArray(update)) challenge = update[0].$set;
    return { modifiedCount: 1 };
  });
  t.mock.method(Codes, 'findOneAndUpdate', async () => challenge);
  let code;
  await service.issue(form.email, async (_, otp) => { code = otp; }, 'reset:id:0');
  assert.equal(await service.consume(form.email, code), false);
  assert.equal(await service.consume(form.email, code, 'reset:id:1'), false);
  assert.equal(await service.consume(form.email, code, 'reset:id:0'), true);
});

test('an old token cannot authenticate to protected or optional routes after reset', async t => {
  const { protect, optionalProtect } = require('../middleware/auth');
  const token = require('jsonwebtoken').sign({id:'test'}, process.env.JWT_SECRET);
  t.mock.method(User, 'findById', () => ({select: async () => ({sessionVersion:1})}));
  const req = { headers: { authorization: 'Bearer ' + token } };
  const res = response();
  await protect(req, res, () => assert.fail('Old token was accepted'));
  assert.equal(res.statusCode, 401);
  await optionalProtect(req, res, () => {});
  assert.equal(req.user, null);
});

test('HTTPS mail verifies the sender and delivers signup and reset messages separately', async t => {
  const send = mailer({ SMTP_FROM: 'sender@example.org', BREVO_API_KEY: 'fixture' });
  const calls = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    calls.push([url, options]);
    return { ok: true, json: async () => options.method === 'GET'
      ? {senders: [{email:'sender@example.org', active:true}]} : {messageId:'accepted'} };
  });
  await send.verify();
  await send('reader@example.org', '123456');
  await send('reader@example.org', '234567', true);
  assert.equal(calls.length, 3);
  assert.equal(calls[1][0], 'https://api.brevo.com/v3/smtp/email');
  const body = JSON.parse(calls[1][1].body);
  assert.deepEqual(body.to, [{email:'reader@example.org'}]);
  assert.match(body.textContent, /sign-up code is 123456/);
  assert.match(JSON.parse(calls[2][1].body).textContent, /password reset code is 234567/);
});

test('HTTPS mail rejects failed or unconfirmed deliveries', async t => {
  const send = mailer({SMTP_FROM:'sender@example.org', BREVO_API_KEY:'fixture'});
  t.mock.method(global, 'fetch', async () => ({ok:true, json:async()=>({})}));
  await assert.rejects(send.verify(), /not active/);
  await assert.rejects(send('reader@example.org','123456'), /unconfirmed/);
  global.fetch.mock.mockImplementation(async () => ({ok:false}));
  await assert.rejects(send('reader@example.org','123456'), /rejected/);
});
