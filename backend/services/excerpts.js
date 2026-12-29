const { detectCategory } = require('./ragService');
const { textKey } = require('./reliability');

// Exact page excerpts are candidates only. A reviewer must check the scan,
// election and category before adding a pending promise to the public tracker.
function candidates(document, category, existing = []) {
  const seen = new Set(existing.map(p => textKey(p.description)));
  const results = [];
  for (const [index, page] of document.rawText.split('\f').entries()) {
    for (const part of page.split(/(?<=[.!?।])\s+|[•●]/u)) {
      const description = part.trim();
      if (description.length < 35 || description.length > 500 ||
          !/\b(?:will|shall|pledge|guarantee)\b|किया जाएगा|करेंगे|जाएगी|வழங்கப்படும்|செய்யப்படும்/iu.test(description)) continue;
      const topic = detectCategory(description);
      const key = textKey(description);
      if ((category && topic !== category) || seen.has(key)) continue;
      seen.add(key);
      results.push({
        party: document.party._id, partyAbbreviation: document.party.abbreviation,
        manifesto: document._id, election: document.election, year: document.year, sourcePage: index + 1,
        status: 'Pending', category: topic, description,
        title: description.length > 100 ? description.slice(0, 97).replace(/\s+\S*$/, '') + '…' : description,
      });
    }
  }
  return results;
}

function matchesPage(doc, fields, page) {
  return Number.isInteger(page) && page > 0 && !!doc?.pdfId &&
    String(doc.party) === String(fields.party) && doc.election === fields.election &&
    doc.year === Number(fields.year) && !!fields.description?.trim() &&
    !!doc.rawText?.split('\f')[page - 1]?.includes(fields.description);
}
module.exports = { candidates, matchesPage };
