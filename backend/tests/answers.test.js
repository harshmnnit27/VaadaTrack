const { test } = require('node:test');
const assert = require('node:assert/strict');
process.env.GROQ_API_KEY = 'test-only';
const ai = require('../services/aiService');
const rag = require('../services/ragService');
const { prepare } = require('../services/answers');
const Manifesto = require('../models/Manifesto');
const { streamChat } = require('../controllers/aiController');

const ids = ['a'.repeat(24), 'b'.repeat(24)];
const messages = [{ role: 'user', content: 'What about schools?' }];

test('page chunks preserve blank pages, short promises and unique indices', () => {
  const chunks = rag.chunkPages('Cover\f\fBuild ten schools\f' + 'new '.repeat(110));
  assert.deepEqual(chunks.map(c => c.page), [1,3,4,4]);
  assert.deepEqual(chunks.map(c => c.chunkIndex), [0,1,2,3]);
  assert.equal(rag.chunkText('Legacy text')[0].page, undefined);
});

test('long document batching includes the final section', () => {
  const text = 'education '.repeat(8000) + 'नया विद्यालय';
  assert.equal(ai.sections(text).join(''), text);
  assert.ok(ai.sections(text).every(s => s.length <= 14000));
});

test('comparison numbers sources across both documents without leaking embeddings', async t => {
  t.mock.method(Manifesto, 'findById', id => ({
    populate: async () => ({
      party: { name: id }, election: 'Assembly', status: 'indexed', pdfId: id === ids[0] ? id : null,
      chunks: [{ text: 'schools', page: 3, embedding: [1] }],
    }),
  }));
  t.mock.method(rag, 'retrieveRelevantChunks', async (query, chunks) => chunks);
  const result = await prepare({ messages, ids, language: 'Hindi' });
  assert.deepEqual(result.sources.map(s => s.page), [3, null]);
  assert.deepEqual(result.sources.map(s => s.number), [1, 2]);
  assert.match(result.messages[0].content, /Hindi/);
  assert.doesNotMatch(JSON.stringify(result), /embedding/);
});

test('invalid chat roles and duplicate documents are rejected', async () => {
  await assert.rejects(prepare({ messages: [{ role: 'system', content: 'hello' }] }), { status: 400 });
  await assert.rejects(prepare({ messages, ids: [ids[0], ids[0]] }), { status: 400 });
});

test('stream includes source metadata before text and a completion event', async t => {
  t.mock.method(ai, 'complete', async function* () {
    yield { choices: [{ delta: { content: 'नमस्ते' } }] };
  });
  const output = [];
  await streamChat({ body: { messages } }, {
    on() {}, set() {}, end() {}, write(line) { output.push(JSON.parse(line)); },
  });
  assert.deepEqual(output, [{ sources: [] }, { text: 'नमस्ते' }, { done: true }]);
});

test('parser preserves physical pages in a two-page PDF', async () => {
  const pdf = require('../services/pdfSource');
  let data = '%PDF-1.4\n';
  const offsets = [];
  function object(body) {
    offsets.push(data.length);
    data += offsets.length + ' 0 obj\n' + body + '\nendobj\n';
  }
  object('<< /Type /Catalog /Pages 2 0 R >>');
  object('<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>');
  for (const [index, label] of ['Cover', 'Build ten schools'].entries()) {
    object('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 7 0 R >> >> /Contents ' + (4 + 2 * index) + ' 0 R >>');
    const stream = 'BT /F1 12 Tf 40 600 Td (' + label + ') Tj ET\n';
    object('<< /Length ' + stream.length + ' >>\nstream\n' + stream + 'endstream');
  }
  object('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const start = data.length;
  data += 'xref\n0 8\n0000000000 65535 f \n' +
    offsets.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('') +
    'trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF\n';
  assert.equal((await pdf.extractDocument(Buffer.from(data))).rawText, 'Cover\fBuild ten schools');
});

test('simple explanations preserve the selected language and pledge constraints', async () => {
  for (const language of ['Tamil', 'Bengali']) {
    const result = await prepare({ messages, language, simple: true });
    const instructions = result.messages[0].content;
    assert.ok(instructions.includes('Reply in ' + language));
    assert.match(instructions, /Preserve amounts, dates and conditions/);
    assert.deepEqual(result.sources, []);
  }
  const regular = await prepare({ messages });
  assert.doesNotMatch(regular.messages[0].content, /Explain only the supplied promise/);
});

test('empty legacy manifesto is unavailable while readable BSP records stay searchable', async t => {
  const {getManifestos, getManifestoById} = require('../controllers/manifestoController');
  const rows = ids.map(_id => new Manifesto({_id, status:'indexed', summary:'stale'}));
  t.mock.method(Manifesto, 'find', filter => {
    if (filter._id) {
      assert.ok(filter['chunks.text'].$not.test('Read'));
      assert.ok(!filter['chunks.text'].$not.test('  \n'));
      return {select:()=>({lean:async()=>[{_id:ids[0],rawText:'\n'.repeat(40)}]})};
    }
    return {populate:()=>({select:()=>({sort:async()=>rows})})};
  });
  t.mock.method(Manifesto, 'findById', ()=>({populate:()=>({select:async()=>rows[0]})}));
  let data;
  const res = {json: value=>{data=value;}};
  await getManifestos({query:{}}, res);
  assert.deepEqual(data.map(m=>m.status), ['failed','indexed']);
  assert.equal(data[0].needsSource,true);
  assert.equal(data[0].summary,'');
  await getManifestoById({params:{id:ids[0]}},res);
  assert.equal(data.status,'failed');
});

test('direct requests reject blank passages before retrieval', async t => {
  t.mock.method(Manifesto, 'findById', () => ({
    populate: async () => ({status:'indexed',chunks:[{text:'  \n'}]}),
  }));
  await assert.rejects(prepare({messages,ids:[ids[0]]}), /no searchable text/);
});
