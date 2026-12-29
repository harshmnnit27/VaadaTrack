import { useReading } from '../context/reading';
import Performance, { ViewPicker } from '../components/insights/PerformancePanel';
import { heat, bands } from '../components/insights/metrics';
import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { manifestoAPI } from '../services/api';
import { groupBy, loadInsights, regionFor, regions, scopes, statuses, summarize } from '../components/insights/data';
import { StatusBadge } from '../components/common';

// Projected state outlines from COVID19India's maps/india.json (see public/india-map-license.txt).
import RegionParties from '../components/insights/RegionParties';
import { labels } from '../components/insights/labels';
import outlines from '../components/insights/india.json';

// Enlarge the touch targets for small and island territories.
const markers = { DL:[185,179], CH:[178,139], DN:[110,341], LD:[73,527], PY:[231,503], AN:[463,516] };

const colors = ['#11966f', '#eeaa38', '#889bb3', '#d65a4b', '#3b82f6', '#a855f7'];

function StateMap({ rows, area, select, year, party, library, performance, toggleLayer }) {
  const scores = new Map(groupBy(rows, row => row.region).map(([id,list]) => [id,summarize(list).score]));
  const layerStyle = code => performance && scores.has(code) ? { '--heat': heat(scores.get(code)) } : undefined;
  const documents = library.filter(doc => (!year || String(doc.year) === year) && (!party || doc.party?._id === party));
  const available = new Map(groupBy(documents, doc => regionFor(doc.election)).map(([id,list]) => [id,list.length]));

  const counts = new Map(groupBy(rows, p => p.region).map(([key, list]) => [key, list.length]));
  const [zoom, setZoom] = useState(false);
  const [hover, setHover] = useState('');
  const shown = hover || area;
  const documentCount = shown ? available.get(shown) : documents.length;
  const count = shown ? counts.get(shown) : rows.length;
  return <section className="ins-panel">
    <div className="ins-head">
      <h2>India by region</h2>
      <select aria-label="Region" value={area} onChange={e => select(e.target.value)}>
        {[...scopes].map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </div>
    <div className="ins-pills mt-4">
      <button aria-pressed={!performance} onClick={() => toggleLayer(false)}>Coverage</button>
      <button aria-pressed={performance} onClick={() => toggleLayer(true)}>Fulfillment heatmap</button>
    </div>
    {performance && <div className="heat-key">{bands.map((color,i) => <span key={color}>
      <i style={{background:color}}/>{i*20}–{i === 4 ? 100 : i*20+19}%</span>)}
      <span><i/>No score</span>
    </div>}
    <div className="ins-map-frame">
    <svg className={'ins-map' + (zoom ? ' enlarged' : '')} viewBox="-70 0 710 620" role="group" aria-label="States and union territories">
      {regions.map(([code, name]) => {
        const n = counts.get(code);
        const label = name + ', ' + (n ? n + (n === 1 ? ' promise' : ' promises') : available.has(code) ? 'manifesto available' : 'no data') + (performance && n ? ', score ' + scores.get(code) + '%' : '');
        const toggle = () => { setHover(''); select(area === code ? '' : code); };
        return <g key={code} role="button" tabIndex={0} aria-label={label}
          style={layerStyle(code)} className={performance ? 'heat' : n ? 'has-data' : available.has(code) ? 'has-document' : ''} aria-pressed={area === code}
          onMouseEnter={() => setHover(code)} onMouseLeave={() => setHover('')}
          onFocus={() => setHover(code)} onBlur={() => setHover('')}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
          }} onClick={toggle}>
          <title>{label}</title>
          <path d={outlines[code]} fillRule="evenodd"/>
        </g>;
      })}
      {Object.entries(markers).map(([code, [x,y]]) =>
        <circle key={code} cx={x} cy={y} r="7" aria-hidden="true"
          style={layerStyle(code)} className={performance ? 'heat' : counts.has(code) ? 'has-data' : available.has(code) ? 'has-document' : ''} data-selected={area === code}
          onMouseEnter={() => setHover(code)} onMouseLeave={() => setHover('')}
          onClick={() => { setHover(''); select(area === code ? '' : code); }}>
          <title>{scopes.get(code)}</title>
        </circle>)}
      {regions.map(([code, name]) => {
        const [x, y, anchorX, anchorY] = labels[code];
        const lines = name === 'Dadra and Nagar Haveli and Daman and Diu' ? ['Dadra and Nagar', 'Haveli and Daman', 'and Diu']
          : code === 'AN' ? ['Andaman and', 'Nicobar Islands']
          : code === 'UP' || code === 'MP' || code === 'TN' ? name.split(' ') : [name];
        const width = Math.max(...lines.map(line => line.length)) * 7.8;
        return <g className="ins-label" key={code} aria-hidden="true"
          data-active={area === code || hover === code}
          onMouseEnter={() => setHover(code)} onMouseLeave={() => setHover('')}
          onClick={() => { setHover(''); select(area === code ? '' : code); }}>
          {anchorX && <line x1={x} y1={y} x2={anchorX} y2={anchorY}/>}
          {anchorX && <rect x={x - width / 2} y={y - lines.length * 8}
            width={width} height={lines.length * 16} fill="var(--bg-card)"/>}
          <text x={x} y={y}>{lines.map((line, i) =>
            <tspan key={line} x={x} y={y + 16 * (i - (lines.length - 1) / 2)}>{line}</tspan>)}</text>
        </g>;
      })}
    </svg>
    </div>
    <button className="ins-zoom" aria-pressed={zoom} onClick={() => setZoom(!zoom)}>{zoom ? 'Fit map' : 'Zoom in'}</button>
    <p className="ins-caption">{scopes.get(shown)} · {count || 0} tracked
      {performance && scores.has(shown) && <span> · Score {scores.get(shown)}%</span>}
      {!!documentCount && <span> · {documentCount} sourced {documentCount === 1 ? 'manifesto' : 'manifestos'}</span>}</p>
    {Object.hasOwn(labels, area) && <a className="ins-jump" href="#regional-parties">View parties and promises ↓</a>}
    <div className="ins-pills">
      {['', 'national', 'other'].map(key => <button key={key} aria-pressed={area === key}
        onClick={() => select(key)}>{scopes.get(key)} ({key ? counts.get(key) || 0 : rows.length})</button>)}
    </div>
    <p className="ins-note">{performance ? 'Scores give full credit for fulfilled promises and half for partial fulfillment. All tracked promises count in the denominator. Select a region for its sample size.' : 'Green indicates tracked promises. Blue indicates a sourced manifesto without matching promises. Orange marks your selection.'} National promises are counted separately. <a href="https://github.com/covid19india/covid19india.github.io/blob/master/public/maps/india.json" className="underline">Map source</a> · <a className="underline" href="/india-map-license.txt">License</a></p>
  </section>;
}

function Breakdown({ rows }) {
  const { counts } = summarize(rows);
  let offset = 0;
  const segments = counts.map((n, i) => {
    const start = offset;
    offset += 100 * n / rows.length;
    return colors[i] + ' ' + start + '% ' + offset + '%';
  });
  return <div className="ins-breakdown">
    <div aria-hidden="true" className="ins-ring" style={{ background: 'conic-gradient(' + segments.join(',') + ')' }}>
      <span><strong>{rows.length}</strong>Tracked</span>
    </div>
    <ul>{statuses.map((status, i) => <li key={status}>
      <i style={{ background: colors[i] }}/>{status} <b>{counts[i]}</b>
    </li>)}</ul>
  </div>;
}

function Report({ rows }) {
  const party = rows[0].party;
  const { counts, score } = summarize(rows);
  return <article className="ins-panel ins-report">
    <div className="ins-head">
      <h3>{party ? <Link to={'/parties/' + party._id}>{party.name} ↗</Link> : 'Unassigned party'}</h3>
      <strong>{score}%</strong>
    </div>
    <p className="ins-note">{rows.length} tracked · Weighted fulfillment</p>
    <div className="ins-stack" aria-hidden="true">{counts.map((n, i) =>
      <span key={statuses[i]} style={{ flex: n, background: colors[i] }}/>)}</div>
    <div className="ins-counts">{statuses.map((status, i) =>
      <span key={status}><i style={{ background: colors[i] }}/>{status} <b>{counts[i]}</b></span>)}</div>
    <details>
      <summary>View elections and promises</summary>
      {groupBy(rows, p => p.election).map(([label, list]) => <div key={label}>
        <h4>{label} · {summarize(list).score}%</h4>
        {list.map(p => <Link key={p._id} to={'/promises/' + p._id}>{p.title}<StatusBadge status={p.status}/></Link>)}
      </div>)}
    </details>
  </article>;
}

export default function InsightsPage() {
  const { t } = useReading();
  const [library, setLibrary] = useState([]);
  useEffect(() => {
    let active = true;
    manifestoAPI.getAll().then(({data}) => {
      if (active) setLibrary(data.filter(doc => doc.status === 'indexed' && doc.sourceUrl));
    }).catch(() => { if (active) setLibrary(null); });
    return () => { active = false; };
  }, []);
  const [records, setRecords] = useState(null);
  const [attempt, retry] = useState(0);
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const controller = new AbortController();
    loadInsights(controller.signal).then(data => {
      if (!controller.signal.aborted) setRecords(data);
    }).catch(() => { if (!controller.signal.aborted) setRecords(false); });
    return () => controller.abort();
  }, [attempt]);

  if (records === null) return <p className="vt-wrap py-12">Loading election data…</p>;
  if (!records) return <div role="alert" className="vt-wrap py-12">Could not load the full promise list.{' '}
    <button className="vt-action" onClick={() => { setRecords(null); retry(n => n + 1); }}>Retry</button></div>;

  const view = ['rankings','elections','changes'].includes(params.get('view')) ? params.get('view') : 'map';
  const performance = params.get('layer') === 'score';
  const area = params.get('region') || '';
  const isRegion = Object.hasOwn(labels, area);
  const year = params.get('year') || '';
  const party = params.get('party') || '';
  const category = params.get('category') || '';
  function filter(key, value) {
    const next = new URLSearchParams(params);
    if (key === 'pair') {
      next.set('earlier',value.prior.label);
      next.set('later',value.current.label);
    } else if (value) next.set(key, value);
    else next.delete(key);
    if (['party','region','year'].includes(key)) next.delete('category');
    if (!['view','pair','layer'].includes(key)) {
      next.delete('earlier'); next.delete('later');
    }
    setParams(next);
  }
  const coverage = records.concat(library || []);
  const years = [...new Set(coverage.map(p => p.year).filter(Boolean))].sort((a,b) => b-a);
  const parties = new Map(coverage.filter(p => p.party).map(p => [p.party._id, p.party.name]));
  const base = records.filter(p => (!year || String(p.year) === year) && (!party || p.party?._id === party));
  const local = base.filter(p => !area || p.region === area);
  const categories = groupBy(local, p => p.category);
  const rows = local.filter(p => !category || p.category === category);

  return <div className="vt-wrap insights">
    <p className="vt-kicker">Election insights</p>
    <div className="ins-head ins-title">
      <h1>{t('Promise tracker')}</h1>
      <div className="ins-filters">
        <select aria-label="Election year" value={year} onChange={e => filter('year', e.target.value)}>
          <option value="">{['elections','changes'].includes(view) ? 'Any later year' : 'All years'}</option>
          {years.map(y => <option key={y}>{y}</option>)}
        </select>
        <select aria-label="Party" value={party} onChange={e => filter('party', e.target.value)}>
          <option value="">All parties</option>
          {[...parties].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <button onClick={() => setParams({})}>{t('Reset')}</button>
      </div>
    </div>
    <ViewPicker view={view} change={key => filter('view',key === 'map' ? '' : key)}/>
    {view !== 'map' ? <Performance {...{records,view,year,party,area,category,params,filter}}/> : <>
    {library === null && <p role="alert">Manifesto coverage is temporarily unavailable. Promise totals are still shown.</p>}
    <div className="ins-grid ins-overview">
      <StateMap performance={performance} toggleLayer={on => filter('layer',on ? 'score' : '')} library={library || []} year={year} party={party} rows={category ? base.filter(p => p.category === category) : base} area={area} select={key => filter('region', key)} />
      {isRegion && <RegionParties area={area} rows={rows} records={records} party={party} filtered={year || category}/>}
      <section className={'ins-panel' + (isRegion ? ' ins-local-summary' : '')} aria-live="polite">
        <h2>{scopes.get(area) || 'Unknown region'}{category && ' · ' + category}</h2>
        {rows.length ? <Breakdown rows={rows}/> : <p className="my-6">No published promises for this selection. Try another region, party or year.</p>}
        {!!categories.length && <>
          <div className="ins-head"><h3>Promises by topic</h3>
            {category && <button onClick={() => filter('category', '')}>Clear topic</button>}</div>
          <div className="ins-topics">
            {categories.map(([name, list]) => <button key={name} aria-pressed={category === name}
              onClick={() => filter('category', category === name ? '' : name)}>
              {name}<span><i style={{ width: (list.length / categories[0][1].length * 100) + '%' }}/></span>{list.length}
            </button>)}
          </div>
        </>}
      </section>
    </div>
    <h2 className="mt-9">Party report cards</h2>
    <p className="ins-note mb-5">Each fulfilled promise earns one point and each partially fulfilled promise earns half. The percentage uses all selected promises, including pending and broken commitments.</p>
    <div className="ins-grid">
      {groupBy(rows, p => p.party?._id).map(([id, list]) => <Report key={id || 'unknown'} rows={list}/>)}
    </div>
    {!rows.length && <p>No report cards for this selection.</p>}
    <p className="ins-note mt-6">Regions are inferred from election names. Unclassified records have no recognized region or national election label. Scores reflect published statuses, including historical decisions.</p>
    </>}
  </div>;
}
