const test = require('node:test');
const assert = require('node:assert/strict');
const { createCanvas, GlobalFonts } = require('@napi-rs/canvas');
const { parseCatalogue } = require('../services/sansad');
const { extractDocument } = require('../services/pdfSource');

test('catalogue accepts only official PDF paths and deduplicates entries', () => {
  const content = ['/uploads/A.pdf?updated_at=2024-01-01T00:00:00.000Z', '/uploads/B.pdf',
    '/uploads/B.pdf', '', 'https://example.org/A.pdf', '/uploads/../A.pdf', '/uploads/file.txt']
    .map(url => ({ name: '2024 (Hindi)', url }));
  const attributes = { isActive: true, documents: [{ heading: 'Test Party', content }] };
  const json = { props: { pageProps: { manifestosData: [{ attributes }] } } };
  const entries = parseCatalogue('<script id="__NEXT_DATA__">' + JSON.stringify(json) + '</script>');
  assert.equal(entries.length, 2);
  assert.equal(entries[0].language, 'hin');
  assert.equal(entries[0].year, '2024');
  assert.equal(entries[1].url, 'https://sansad.in/uploads/B.pdf');
  assert.throws(() => parseCatalogue('<html>unavailable</html>'));
});

// A raster-only page with no PDF text operators.
function imagePDF() {
  GlobalFonts.registerFromPath(require.resolve('pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf'), 'FixtureFont');
  const canvas = createCanvas(900, 200);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, 900, 200);
  ctx.fillStyle = 'black';
  ctx.font = '56px FixtureFont';
  ctx.fillText('Build ten new schools', 50, 110);
  const pixels = ctx.getImageData(0, 0, 900, 200).data.filter((_, i) => i % 4 === 0);
  const image = Buffer.from(pixels).toString('hex') + '>';
  let data = '%PDF-1.4\n';
  const offsets = [];
  function object(body) {
    offsets.push(data.length);
    data += offsets.length + ' 0 obj\n' + body + '\nendobj\n';
  }
  object('<< /Type /Catalog /Pages 2 0 R >>');
  object('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 450 100] /Resources << /XObject << /Im 5 0 R >> >> /Contents 4 0 R >>');
  const paint = 'q 450 0 0 100 0 0 cm /Im Do Q\n';
  object('<< /Length ' + paint.length + ' >>\nstream\n' + paint + 'endstream');
  object('<< /Type /XObject /Subtype /Image /Width 900 /Height 200 /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /ASCIIHexDecode /Length ' + image.length + ' >>\nstream\n' + image + '\nendstream');
  const start = data.length;
  return Buffer.from(data + 'xref\n0 6\n0000000000 65535 f \n' +
    offsets.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('') +
    'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF\n');
}

test('scan-only PDF uses local OCR and preserves page attribution', async () => {
  const result = await extractDocument(imagePDF());
  assert.deepEqual(result.ocrPages, [1]);
  assert.match(result.rawText, /new schools/i);
});
