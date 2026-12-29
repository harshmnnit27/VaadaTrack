import { promiseAPI } from '../../services/api';

// Region codes are shared by the geographic map and election filters.
export const regions = [
  ['JK', 'Jammu and Kashmir'], ['LA', 'Ladakh'],
  ['PB', 'Punjab'], ['HP', 'Himachal Pradesh'], ['UK', 'Uttarakhand'],
  ['CH', 'Chandigarh'], ['HR', 'Haryana'], ['DL', 'Delhi'],
  ['RJ', 'Rajasthan'], ['UP', 'Uttar Pradesh'], ['BR', 'Bihar'],
  ['SK', 'Sikkim'], ['AR', 'Arunachal Pradesh'],
  ['AS', 'Assam'], ['NL', 'Nagaland'],
  ['GJ', 'Gujarat'], ['MP', 'Madhya Pradesh'], ['CG', 'Chhattisgarh'],
  ['JH', 'Jharkhand'], ['WB', 'West Bengal'],
  ['ML', 'Meghalaya'], ['MN', 'Manipur'],
  ['DN', 'Dadra and Nagar Haveli and Daman and Diu'], ['MH', 'Maharashtra'],
  ['TS', 'Telangana'], ['OD', 'Odisha'],
  ['TR', 'Tripura'], ['MZ', 'Mizoram'],
  ['GA', 'Goa'], ['KA', 'Karnataka'], ['AP', 'Andhra Pradesh'],
  ['KL', 'Kerala'], ['TN', 'Tamil Nadu'], ['PY', 'Puducherry'],
  ['LD', 'Lakshadweep'], ['AN', 'Andaman and Nicobar Islands'],
];

export const scopes = new Map([
  ['', 'All India'], ['national', 'National elections'], ['other', 'Unclassified'],
  ...regions.map(([code, name]) => [code, name]),
]);

export function regionFor(election) {
  const label = election.replace(/&/g, ' and ').replace(/[^a-z0-9]+/gi, ' ').trim();
  if (/\b(lok sabha|general election|national)\b/i.test(label)) return 'national';
  // Require uppercase abbreviations to avoid matching ordinary words like "as".
  const match = regions.find(([code, name]) =>
    (' ' + label.toLowerCase() + ' ').includes(' ' + name.toLowerCase() + ' ') ||
    label.split(' ').includes(code));
  return match?.[0] || 'other';
}

export const statuses = ['Fulfilled', 'Partially Fulfilled', 'Pending', 'Broken', 'In Progress', 'Unverifiable'];

export function summarize(rows) {
  const counts = statuses.map(status => rows.filter(row => row.status === status).length);
  const score = rows.length ? Math.round(100 * (counts[0] + counts[1] / 2) / rows.length) : null;
  return { counts, score };
}

export function groupBy(rows, key) {
  const groups = new Map();
  for (const row of rows) {
    const id = key(row);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(row);
  }
  return [...groups].sort((a, b) => b[1].length - a[1].length);
}

export async function loadInsights(signal) {
  const records = new Map();
  let pages = 1;
  for (let page = 1; page <= pages; page++) {
    const { data } = await promiseAPI.getAll({ page, limit: 100 }, signal);
    pages = data.pages;
    for (const row of data.promises) {
      records.set(row._id, { ...row, region: regionFor(row.election) });
    }
    if (page >= pages && records.size !== data.total) throw new Error('Incomplete promise list');
  }
  return [...records.values()];
}
