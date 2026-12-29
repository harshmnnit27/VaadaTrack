// Limit concurrent summarization and embedding work in a single API process.
let tail = Promise.resolve();
let pending = 0;
let failed = 0;
function enqueue(task) {
  pending++;
  tail = tail.then(task).catch(() => {
    failed++;
    console.error(JSON.stringify({ event: 'index_failed' }));
  }).finally(() => { pending--; });
}
module.exports = { enqueue, drain: () => tail, stats: () => ({ pending, failed }) };
