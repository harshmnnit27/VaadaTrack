import { groupBy, summarize } from './data';

export function ranking(rows, key) {
  const groups = groupBy(rows, key).filter(([name]) => name).map(([name,list]) => ({
    name,list,...summarize(list),
  })).sort((a,b) => b.score - a.score || b.list.length - a.list.length || a.name.localeCompare(b.name));
  let rank;
  return groups.map((entry,i) => {
    if (!i || entry.score !== groups[i-1].score) rank = i + 1;
    return { ...entry, rank };
  });
}

export function electionPairs(records) {
  const elections = groupBy(records, p => JSON.stringify([p.year,p.election])).map(([,list]) => {
    const { election:label, year, region } = list[0];
    const type = label.match(/lok sabha|rajya sabha|assembly|local body|general election/i)?.[0].toLowerCase();
    return {label,list,year,region,type};
  }).sort((a,b) => b.year - a.year);
  const pairs = [];
  for (const current of elections) {
    if (!current.type || current.region === 'other') continue;
    for (const prior of elections) {
      if (prior.region === current.region && current.year > prior.year && current.type === prior.type) {
        pairs.push({ current, prior });
      }
    }
  }
  return pairs;
}

const skip = new Set('a an and of for in on the to at by with from will would shall all we our india indian government state provide new every scheme'.split(' '));
const opposites = [['increase','reduce'],['raise','lower'],['expand','abolish'],['introduce','abolish'],['ban','allow'],['support','oppose']];
const verbs = new Set(opposites.flat());
function tokens(title) {
  return new Set(title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu,' ').split(' ')
    .filter(word => word && !skip.has(word)));
}

export function changes({ prior, current }) {
  const matches = [];
  const previous = groupBy(prior.list, p => p.party?._id);
  const byParty = new Map(previous.map(([id,list]) => [id,list.map(p => [p,tokens(p.title)])]));
  for (const after of current.list) {
    if (!after.party?._id) continue;
    const b = tokens(after.title);
    for (const [before,a] of byParty.get(after.party._id) || []) {
      const common = [...a].filter(word => b.has(word));
      const topics = common.filter(word => !verbs.has(word) && !/^\d+$/.test(word));
      const opposite = opposites.some(([x,y]) => (a.has(x) && b.has(y)) || (a.has(y) && b.has(x)));
      const exact = before.title.trim().toLowerCase() === after.title.trim().toLowerCase();
      if (!exact && (topics.length < 2 || common.length / Math.max(a.size,b.size) < 0.55)) continue;
      matches.push({before,after,topics,kind:opposite ? 'Possible reversal' : exact ? 'Repeated title' : 'Similar pledge'});
    }
  }
  return matches;
}

export const bands = ['#cc8965','#e9c168','#a2b863','#57945c','#236142'];
export const heat = score => bands[Math.min(4,Math.floor(score / 20))];
