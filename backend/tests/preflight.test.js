const { test } = require('node:test');
const assert = require('node:assert/strict');
const { checkConfig } = require('../utils/preflight');

const env = {
  NODE_ENV:'production', FRONTEND_URL:'https://tracker.example.org', JWT_SECRET:'x'.repeat(40),
  MONGODB_URI:'mongodb+srv://cluster.example.org/tracker', GROQ_API_KEY:'fixture',
  SMTP_HOST:'mail.example.org', SMTP_PORT:'587', SMTP_FROM:'test@example.org',
  SMTP_USER:'fixture', SMTP_PASS:'private-value',
};
test('preflight checks production settings without contacting providers', () => {
  assert.deepEqual(checkConfig(env), []);
  for (const override of [{FRONTEND_URL:''},{ALLOWED_ORIGINS:'http://example.org'},
    {JWT_SECRET:'short'},{SMTP_FROM:'invalid'},{SMTP_PASS:''},{JWT_EXPIRES_IN:'0d'},
    {MONGODB_URI:'mongodb://localhost/test'},{GROQ_API_KEY:'offline-test-only'}]) {
    assert.ok(checkConfig({...env,...override}).length, Object.keys(override)[0]);
  }
});
test('preflight diagnoses malformed settings without exposing credentials', () => {
  const messages = checkConfig({...env, MONGODB_URI:'private-value', FRONTEND_URL:'https://private-value:bad'});
  assert.equal(messages.length, 2);
  assert.doesNotMatch(messages.join(' '), /private-value/);
});
