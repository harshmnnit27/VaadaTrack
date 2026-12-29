const mongoose = require('mongoose');
const { finished } = require('node:stream/promises');
const { copyFile, mkdtemp, rm } = require('node:fs/promises');
const path = require('node:path');
const { createWorker } = require('tesseract.js');
const { createCanvas } = require('@napi-rs/canvas');

const languages = ['eng', 'hin', 'tam', 'tel'];
function bucket() {
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'manifestoPDFs' });
}

async function makeWorker(language) {
  if (!languages.includes(language)) throw new Error('Unknown OCR language');
  const codes = language === 'eng' ? ['eng'] : [language, 'eng'];
  const langPath = await mkdtemp(path.join(require('node:os').tmpdir(), 'vaada-ocr-'));
  try {
    for (const code of codes) {
      const folder = path.dirname(require.resolve('@tesseract.js-data/' + code));
      const file = code + '.traineddata.gz';
      await copyFile(path.join(folder, '4.0.0_best_int', file), path.join(langPath, file));
    }
    return await createWorker(codes.join('+'), 1, { langPath, cacheMethod: 'none', errorHandler: () => {} });
  } finally {
    await rm(langPath, { recursive: true, force: true });
  }
}

async function recognize(page, worker) {
  const { width, height } = page.getViewport({ scale: 1 });
  const scale = Math.min(3, 2400 / Math.max(width, height));
  const viewport = page.getViewport({ scale });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  try {
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
    const { data } = await worker.recognize(canvas.toBuffer('image/png'));
    return { text: data.text.trim(), confidence: data.confidence };
  } finally {
    canvas.width = canvas.height = 1;
  }
}

function usable(text) {
  const chars = text.replace(/\s/g, '');
  return chars.length > 0 && (chars.match(/[\p{L}\p{N}\p{M}]/gu) || []).length >= chars.length * 0.5 &&
    !/[\uFFFD\uE000-\uF8FF]/.test(chars);
}

async function extractDocument(buffer, language = 'eng') {
  const { getDocument, OPS } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const root = path.dirname(require.resolve('pdfjs-dist/package.json'));
  const task = getDocument({
    data: Uint8Array.from(buffer), isEvalSupported: false, maxImageSize: 32000000,
    standardFontDataUrl: root + '/standard_fonts/', cMapUrl: root + '/cmaps/', cMapPacked: true,
    wasmUrl: root + '/wasm/',
  });
  let worker;
  const pages = [];
  const ocrPages = [];
  const skippedPages = [];
  try {
    const doc = await task.promise;
    if (doc.numPages > 500) throw new Error('Maximum 500 pages');
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent().catch(() => ({ items: [] }));
      let text = content.items.map(item => item.str || '').join(' ').replace(/\s+/g, ' ').trim();
      const weak = !usable(text);
      const imageWithSparseText = text.length < 100 && (await page.getOperatorList()).fnArray.some(op =>
        op === OPS.paintImageXObject || op === OPS.paintInlineImageXObject || op === OPS.paintImageMaskXObject);
      if (weak || imageWithSparseText) {
        worker ||= await makeWorker(language);
        const scan = await recognize(page, worker);
        if (usable(scan.text) && scan.confidence >= 55 && (weak || scan.text.length > text.length)) {
          text = scan.text;
          ocrPages.push(i);
        } else if (weak || !/[\p{L}]{3}/u.test(text)) {
          text = '';
          skippedPages.push(i);
        }
      }
      pages.push(text.replace(/\f/g, ' '));
      page.cleanup();
    }
    return { rawText: pages.join('\f'), ocrPages, skippedPages, pageCount: pages.length };
  } finally {
    await worker?.terminate();
    await task.destroy();
  }
}

async function save(buffer) {
  const stream = bucket().openUploadStream('manifesto.pdf');
  const completion = finished(stream);
  stream.end(buffer);
  await completion;
  return stream.id;
}

async function read(id) {
  const parts = [];
  for await (const part of bucket().openDownloadStream(id)) parts.push(part);
  return Buffer.concat(parts);
}

module.exports = { extractDocument, languages, save, read, bucket };
