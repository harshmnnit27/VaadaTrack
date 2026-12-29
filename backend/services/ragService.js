/**
 * RAG Service - Neural Embeddings using Xenova/transformers (via Worker Thread)
 */

const { Worker } = require('worker_threads');
const path = require('path');

let worker = null;
let messageIdCounter = 0;
const pendingRequests = new Map();
const WORKER_TIMEOUT_MS = 60_000;

const rejectAllPending = (reason) => {
  for (const [, entry] of pendingRequests.entries()) {
    clearTimeout(entry.timer);
    entry.reject(new Error(reason));
  }
  pendingRequests.clear();
};

const getWorker = () => {
  if (!worker) {
    worker = new Worker(path.join(__dirname, '../workers/embeddingWorker.js'));
    worker.on('message', (response) => {
      const { id, success, data, error } = response;
      if (pendingRequests.has(id)) {
        const { resolve, reject, timer } = pendingRequests.get(id);
        clearTimeout(timer);
        pendingRequests.delete(id);
        if (success) {
          resolve(data);
        } else {
          reject(new Error(error));
        }
      }
    });
    worker.on('error', (error) => {
      console.error('Worker error:', error);
      rejectAllPending(`Embedding worker error: ${error.message}`);
      worker = null;
    });
    worker.on('exit', (code) => {
      if (code !== 0) {
        console.error(`Worker stopped with exit code ${code}`);
        rejectAllPending(`Embedding worker exited unexpectedly (code ${code})`);
      }
      worker = null; // Recreate if it dies
    });
  }
  return worker;
};

const callWorker = (type, payload) => {
  const w = getWorker();
  const id = ++messageIdCounter;

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (pendingRequests.has(id)) {
        pendingRequests.delete(id);
        reject(new Error(`Embedding worker timed out after ${WORKER_TIMEOUT_MS}ms`));
      }
    }, WORKER_TIMEOUT_MS);
    if (timer.unref) timer.unref();

    pendingRequests.set(id, { resolve, reject, timer });
    w.postMessage({ id, type, payload });
  });
};

// Word-based chunking
const chunkText = (text, chunkSize = 100, overlap = 20) => {
  const words = text.split(/\s+/).filter(w => w.trim().length > 0);
  const chunks = [];

  for (let i = 0; i < words.length; i += (chunkSize - overlap)) {
    const chunkWords = words.slice(i, i + chunkSize);
    const chunkText = chunkWords.join(' ').trim();
    if (chunkText && (i === 0 || chunkWords.length > overlap)) {
      chunks.push({
        text: chunkText,
        chunkIndex: chunks.length,
        category: detectCategory(chunkText)
      });
    }
  }

  return chunks;
};

function chunkPages(rawText) {
  const chunks = [];
  rawText.split('\f').forEach((text, index) => {
    for (const chunk of chunkText(text)) {
      chunks.push({ ...chunk, page: index + 1, chunkIndex: chunks.length });
    }
  });
  return chunks;
}

const detectCategory = (text) => {
  const lower = text.toLowerCase();
  const map = {
    'Agriculture': ['farmer', 'kisan', 'crop', 'agriculture', 'irrigation', 'msp', 'fertilizer', 'farm', 'paddy', 'wheat', 'sugarcane', 'agricultural'],
    'Economy': ['gdp', 'economy', 'growth', 'inflation', 'budget', 'fiscal', 'trade', 'investment', 'manufacturing', 'economic', 'industry'],
    'Defence': ['defence', 'defense', 'military', 'army', 'security', 'border', 'armed'],
    'Education': ['education', 'school', 'university', 'student', 'scholarship', 'teacher', 'college', 'iit', 'iim', 'literacy', 'skill'],
    'Health': ['health', 'hospital', 'medical', 'doctor', 'ayushman', 'medicine', 'clinic', 'healthcare', 'aiims', 'dialysis'],
    'Infrastructure': ['road', 'highway', 'railway', 'airport', 'metro', 'expressway', 'bridge', 'infrastructure'],
    'Employment': ['job', 'employment', 'youth', 'startup', 'rozgar', 'unemploy', 'recruit', 'vacancy', 'work'],
    'Environment': ['environment', 'climate', 'forest', 'pollution', 'renewable', 'solar', 'clean', 'green', 'tree'],
    'Social Welfare': ['welfare', 'pension', 'subsidy', 'bpl', 'ration', 'housing', 'awas', 'poor', 'women', 'ujjwala'],
    'Governance': ['governance', 'corruption', 'transparency', 'digital', 'police', 'law', 'court', 'order'],
    'Technology': ['technology', 'digital', 'internet', '5g', 'broadband', 'cyber', 'artificial intelligence', 'ai'],
    'Taxation': ['tax', 'gst', 'income tax', 'revenue', 'duty'],
  };

  for (const [cat, kws] of Object.entries(map)) {
    if (kws.some(kw => lower.includes(kw))) return cat;
  }
  return 'Other';
};

// Generate neural embeddings for an array of chunks using the Worker Thread
const embedChunks = async (chunks) => {
  if (!chunks.length) return [];
  const results = [];
  for (let i = 0; i < chunks.length; i += 32) {
    results.push(...await callWorker('EMBED_CHUNKS', chunks.slice(i, i + 32)));
  }
  return results;
};

// Calculate cosine similarity between two dense vectors
const cosineSimilarity = (a, b) => {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] ** 2;
    nb += b[i] ** 2;
  }
  return (na === 0 || nb === 0) ? 0 : dot / (Math.sqrt(na) * Math.sqrt(nb));
};

// Retrieve relevant chunks by sending the query to the worker
const retrieveRelevantChunks = async (query, chunks, topK = 5, keywords = '') => {
  if (!chunks || chunks.length === 0) return [];

  const qVec = await callWorker('EMBED_QUERY', query);

  // Supplement English MiniLM similarity with native-script keyword overlap.
  const terms = [...new Set(keywords.normalize().match(/[\p{L}\p{M}]{3,}/gu) || [])].slice(0, 6);
  return chunks
    .map(c => {
      const plainChunk = c.toObject ? c.toObject() : c;
      const similarity = cosineSimilarity(qVec, plainChunk.embedding || []);
      if (!terms.length) return { ...plainChunk, score: similarity };
      const text = plainChunk.text.normalize();
      const overlap = terms.filter(term => text.includes(term)).length / terms.length;
      return { ...plainChunk, score: 0.4 * similarity + 0.6 * overlap };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
};

module.exports = { chunkPages, chunkText, embedChunks, retrieveRelevantChunks, detectCategory };