require('dotenv').config();
const dns = require('node:dns');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const { runtime } = require('./config/runtime');
const indexQueue = require('./services/indexQueue');

async function start() {
  const config = runtime(process.env);
  if (process.env.FORCE_PUBLIC_DNS === 'true') dns.setServers(['8.8.8.8', '8.8.4.4']);
  const app = require('./app')(config);
  await connectDB();
  const server = app.listen(config.port, process.env.BIND_HOST || undefined, () => {
    console.log(JSON.stringify({ event: 'ready', port: config.port }));
  });
  server.on('error', fail);
  let stopping = false;
  function shutdown() {
    if (stopping) return;
    stopping = true;
    app.locals.draining = true;
    console.log(JSON.stringify({ event: 'draining' }));
    setTimeout(() => process.exit(1), 45000).unref();
    server.close(async () => {
      try {
        await indexQueue.drain();
        await mongoose.disconnect();
        process.exit(0);
      } catch (err) { fail(err); }
    });
  }
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

function fail(err) {
  console.error(JSON.stringify({ event: 'startup_or_shutdown_failed', type: err.name,
    reason: err.code || (/^(Missing |Invalid |Set JWT_SECRET)/.test(err.message) ? err.message : 'Check configuration and connectivity') }));
  process.exit(1);
}
start().catch(fail);
