import { useReading } from '../../context/reading';
import React from 'react';
import { Link } from 'react-router-dom';
import { groupBy, scopes, statuses, summarize } from './data';
import { ranking, electionPairs, changes } from './metrics';
import { StatusBadge } from '../common';

const method = 'Each fulfilled promise earns one point and each partial fulfillment earns half. All other statuses count as zero. The score divides points by all tracked promises in the selection.';
const views = { map:'India map', rankings:'Party rankings', elections:'Election comparison', changes:'Promise changes' };

export function ViewPicker({ view, change }) {
  const { t } = useReading();
  return <nav className="performance-nav" aria-label="Insight views">
    {Object.entries(views).map(([id,label]) => <button key={id} aria-pressed={id === view}
      onClick={() => change(id)}>{t(label)}</button>)}
  </nav>;
}

function Pledge({ item }) {
  return <Link className="performance-pledge" to={'/promises/' + item._id}>
    <span>{item.party?.abbreviation} · {item.title}</span><StatusBadge status={item.status}/>
  </Link>;
}

function Scores({ title, entries, parties }) {
  return <section className="ins-panel">
    <h2>{title}</h2>
    <p className="ins-note">Open a row to see the underlying promises.</p>
    {entries.map(({name,list,score,counts,rank}) => <details key={name} className="performance-row">
      <summary>
        <span className="performance-name">{parties && <b>#{rank} </b>}{parties ? list[0].party.name : name}</span>
        <strong>{score}%</strong>
        <span className="performance-track"><i style={{width:score+'%'}}/></span>
        <small>{list.length} tracked · {counts[0]} fulfilled · {counts[1]} partial · {counts[2]} pending</small>
      </summary>
      {list.map(item => <Pledge item={item} key={item._id}/>)}
    </details>)}
  </section>;
}

function Election({ group }) {
  const {counts,score} = summarize(group.list);
  return <article className="ins-panel">
    <h2>{group.label}</h2>
    <div className="performance-value">{score}% <small>of {group.list.length} tracked</small></div>
    <div className="ins-counts">{statuses.map((label,i) => <span key={label}>{label}<b>{counts[i]}</b></span>)}</div>
    {groupBy(group.list, p => p.party?._id).map(([id,list]) =>
      <details className="performance-row" key={id || 'unknown'}>
        <summary><span>{list[0].party?.abbreviation || list[0].party?.name || 'Unassigned'} · {list.length} tracked</span>
          <strong>{summarize(list).score}%</strong></summary>
        {list.map(item => <Pledge key={item._id} item={item}/>)}
      </details>)}
  </article>;
}

export default function Performance({ records, view, year, party, area, category, params, filter }) {
  const filtered = records.filter(p => (!area || p.region === area) && (!party || p.party?._id === party));
  const scoped = filtered.filter(p => !category || p.category === category);
  const rows = scoped.filter(p => !year || String(p.year) === year);
  const pairs = electionPairs(scoped).filter(p => !year || String(p.current.year) === year);
  const pair = pairs.find(p => p.current.label === params.get('later') && p.prior.label === params.get('earlier')) || pairs[0];
  const comparing = view !== 'rankings';
  const results = view === 'changes' && pair ? changes(pair) : [];
  const delta = pair && summarize(pair.current.list).score - summarize(pair.prior.list).score;
  return <div className="performance">
    <div className="ins-filters">
      <select aria-label="Region" value={area} onChange={e => filter('region', e.target.value)}>
        {[...scopes].map(([id,name]) => <option key={id} value={id}>{name}</option>)}
      </select>
      <select aria-label="Topic" value={category} onChange={e => filter('category',e.target.value)}>
        <option value="">All topics</option>
        {[...new Set(filtered.map(p => p.category))].sort().map(c => <option key={c}>{c}</option>)}
      </select>
      {comparing && pair && <select aria-label="Elections to compare" value={pairs.indexOf(pair)}
        onChange={e => filter('pair', pairs[e.target.value])}>
        {pairs.map(({prior,current},i) => <option key={i} value={i}>{prior.label} → {current.label}</option>)}
      </select>}
    </div>
    {!comparing ? <>
      <h2>Fulfillment by party and topic</h2>
      <p className="ins-note">{method} Equal rounded scores share a rank. Sample sizes vary and may cover different elections. These records do not measure a party’s entire manifesto.</p>
      {rows.length ? <div className="ins-grid">
        <Scores title="Party rankings" entries={ranking(rows, p => p.party?._id)} parties/>
        <Scores title="Topic scores" entries={ranking(rows, p => p.category)}/>
      </div> : <p>No tracked promises match these filters.</p>}
    </> : !pair ? <section className="ins-panel">
      <h2>No comparable elections</h2>
      <p className="ins-note">This selection needs two years of tracked promises in the same region and election type. Clear the filters to see available pairs.</p>
    </section> : <>
      <h2>{pair.prior.label} → {pair.current.label}</h2>
      {view === 'elections' && <p className="ins-note"><b>{delta > 0 ? '+' : ''}{delta} percentage points</b> across the two displayed scores. The party mix and number of promises can change between elections. {method}</p>}
      {view === 'changes' && <section className="ins-panel">
        <h3>{results.length} potential matches</h3>
        <p className="ins-note">We compare titles from the same party for repeated wording, shared key terms and opposing actions. These signals can miss paraphrases or misread context. Check the original promises before drawing conclusions.</p>
        {!results.length && <p className="mt-3">No matching titles found. You can still compare the pledges below.</p>}
        {results.map(({before,after,kind,topics}) => <article key={before._id+after._id} className="performance-row">
          <b>{kind}</b> · {topics.join(', ')}
          <div className="ins-grid"><Pledge item={before}/><Pledge item={after}/></div>
        </article>)}
      </section>}
      <div className="ins-grid"><Election group={pair.prior}/><Election group={pair.current}/></div>
    </>}
  </div>;
}
