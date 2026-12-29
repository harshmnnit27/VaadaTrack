const { execFileSync } = require('node:child_process');
const { MongoClient } = require('mongoose').mongo;
const { runtime } = require('../config/runtime');
const { mailer } = require('../services/signupMail');

function checkConfig(env) {
  const issues = [];
  if (env.NODE_ENV !== 'production') issues.push('Set NODE_ENV to production.');
  try {
    const config = runtime(env);
    if ([...config.origins].some(origin => !origin.startsWith('https://'))) {
      issues.push('Use HTTPS for all browser origins.');
    }
  } catch (error) {
    issues.push(/^(Missing |Invalid (frontend origin|PORT|TRUST_PROXY_HOPS)|Set JWT_SECRET)/.test(error.message)
      ? error.message : 'Invalid browser origin.');
  }
  if (!/^https:\/\//i.test(env.FRONTEND_URL || '')) issues.push('Set FRONTEND_URL to the public HTTPS origin.');
  if (/^(offline-test-only|ci-placeholder|your[_-])/i.test(env.GROQ_API_KEY || '')) issues.push('Replace the test GROQ_API_KEY.');
  if (!mailer(env)) issues.push('Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and SMTP_FROM for verification and password resets.');
  if (env.MONGODB_URI) {
    try {
      const client = new MongoClient(env.MONGODB_URI);
      if (client.options.hosts.some(({host}) => ['localhost','127.0.0.1','::1'].includes(host))) {
        issues.push('Use a MongoDB host reachable from the backend container.');
      }
    } catch { issues.push('Invalid MONGODB_URI.'); }
  }
  if (env.JWT_EXPIRES_IN && !/^[1-9]\d*(s|m|h|d|w|y)$/.test(env.JWT_EXPIRES_IN)) {
    issues.push('Use a positive JWT_EXPIRES_IN duration such as 7d.');
  }
  return issues;
}

async function main() {
  const online = process.argv.includes('--online');
  let env = process.env;
  if (!online) {
    const config = execFileSync('docker', ['compose','config','--format','json'], {
      cwd: require('node:path').resolve(__dirname, '../..'), stdio:['ignore','pipe','pipe'], encoding:'utf8',
    });
    env = JSON.parse(config).services.backend.environment;
  }
  const issues = checkConfig(env);
  if (issues.length) {
    for (const issue of issues) console.error('FAIL', issue);
    process.exitCode = 1;
    return;
  }
  console.log('Production configuration passed.');
  if (!online) return;
  const db = new MongoClient(env.MONGODB_URI, { serverSelectionTimeoutMS:10000 });
  try {
    await db.db().command({ping:1});
    console.log('Database ping passed.');
  } catch {
    console.error('Database ping failed. Check credentials and network access.');
    process.exitCode = 1;
  } finally { await db.close(); }
  try {
    await mailer(env).verify();
    console.log('SMTP connection and authentication passed. No email was sent.');
  } catch {
    console.error('SMTP verification failed. Check credentials and network access.');
    process.exitCode = 1;
  }
}
if (require.main === module) main().catch(() => {
  console.error('Preflight unavailable. Check Docker Compose, the backend environment file and installed dependencies.');
  process.exitCode = 1;
});
module.exports = { checkConfig };
