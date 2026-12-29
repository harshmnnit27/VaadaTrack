// Run on stdin inside the disposable API container. Only delivery is stubbed.
const mongoose = require('mongoose');
async function main() {
  if (process.env.MONGODB_URI !== 'mongodb://db:27017/smoke') throw new Error('Expected smoke database');
  await require('./config/db')();
  try {
    const issued = await require('./services/signupCode').issue('test@example.invalid',
      async (_, code) => process.stdout.write(code));
    if (!issued) throw new Error('Test code unavailable');
  } finally {
    await mongoose.disconnect();
  }
}
main().catch(() => { console.error('Could not create test challenge'); process.exitCode = 1; });
