function validDate(value) {
  if (typeof value !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0,10) === value;
}

function deadline(p, now = Date.now()) {
  const text = p.title + ' ' + p.description;
  const years = new Set(Array.from(text.matchAll(/\bby (?:the end of )?(20\d\d)\b(?![-/])/gi), m => m[1]));
  const date = p.dueDate || (years.size === 1 ? [...years][0] + '-12-31' : null);
  if (!date) {
    const relative = text.match(/\bwithin \d+ (days?|months?|years?)\b/i);
    return relative || years.size > 1 ? { label:relative?.[0] || 'Multiple dates', needsDate:true } : null;
  }
  const today = new Date(now + 19800000).toISOString().slice(0,10);
  return { date, inferred: !p.dueDate, elapsed: date < today,
    needsReview: date < today && !['Fulfilled','Broken'].includes(p.status) };
}
module.exports = { deadline, validDate };
