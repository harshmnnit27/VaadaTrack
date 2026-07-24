/**
 * RAG Service - Neural Embeddings using Xenova/transformers
 */

let pipelineInstance = null;

// Lazy load the pipeline to avoid blocking the main thread on startup
const getPipeline = async () => {
  if (!pipelineInstance) {
    const { pipeline } = await import('@xenova/transformers');
    // Using a popular, lightweight sentence transformer model
    pipelineInstance = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
  }
  return pipelineInstance;
};

// Word-based chunking
const chunkText = (text, chunkSize = 100, overlap = 20) => {
  const words = text.split(/\s+/).filter(w => w.trim().length > 0);
  const chunks = [];

  for (let i = 0; i < words.length; i += (chunkSize - overlap)) {
    const chunkWords = words.slice(i, i + chunkSize);
    const chunkText = chunkWords.join(' ').trim();
    if (chunkText.length > 80) {
      chunks.push({
        text: chunkText,
        chunkIndex: chunks.length,
        category: detectCategory(chunkText)
      });
    }
  }

  return chunks;
};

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

// Generate neural embeddings for an array of chunks
const embedChunks = async (chunks) => {
  if (!chunks.length) return [];
  const extractor = await getPipeline();
  
  const embeddedChunks = [];
  for (const chunk of chunks) {
    const output = await extractor(chunk.text, { pooling: 'mean', normalize: true });
    const embedding = Array.from(output.data);
    embeddedChunks.push({ ...chunk, embedding });
  }
  
  return embeddedChunks;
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

const retrieveRelevantChunks = async (query, chunks, topK = 5) => {
  if (!chunks || chunks.length === 0) return [];
  
  const extractor = await getPipeline();
  const output = await extractor(query, { pooling: 'mean', normalize: true });
  const qVec = Array.from(output.data);

  return chunks
    .map(c => {
      const plainChunk = c.toObject ? c.toObject() : c;
      return { 
        ...plainChunk, 
        score: cosineSimilarity(qVec, plainChunk.embedding || []) 
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, topK); // Use topK here instead of hardcoding 8
};

module.exports = { chunkText, embedChunks, retrieveRelevantChunks, detectCategory };