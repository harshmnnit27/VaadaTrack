import { useReading } from '../context/reading';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { partyAPI, promiseAPI } from '../services/api';
import Village from '../components/layout/Village';
import { StatusBadge } from '../components/common';

const metrics = [
  ['Total promises', '#97622e', 'M6 4H18V20H6ZM9 9H15M9 13H15M9 17H12'],
  ['Fulfilled', '#138363', 'M7 12L11 16L17 8'],
  ['Partially Fulfilled', '#d58a17', 'M12 4V20A8 8 0 0 0 12 4Z'],
  ['In Progress', '#3673ab', 'M9 12H15M12 9L15 12L12 15'],
  ['Unverifiable', '#955faf', 'M9 9a3 3 0 1 1 4 3q-1 0-1 2M12 16v1'],
  ['Broken', '#ce5347', 'M8 8L16 16M16 8L8 16'],
  ['Pending', '#778398', 'M12 6V12L16 15'],
];

function Summary({ stats }) {
  const { t } = useReading();
  const counts = Object.fromEntries(stats?.byStatus.map(s => [s._id, s.count]) || []);
  return <div className="vt-summary">
    {metrics.map(([label, color, path], i) => (
      <Link key={label} to={i ? '/promises?status=' + encodeURIComponent(label) : '/promises'}>
        <svg viewBox="0 0 24 24" stroke={color} fill="none" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          {i > 0 && <circle cx="12" cy="12" r="9"/>}
          <path d={path} fill={i === 2 ? color : 'none'}/>
        </svg>
        <span><strong>{stats ? (i ? counts[label] || 0 : stats.total).toLocaleString('en-IN') : '—'}</strong>{t(label)}</span>
      </Link>
    ))}
  </div>;
}

function Panel({ title, to, items, children }) {
  const { t } = useReading();
  return <section className="vt-panel">
    <div className="vt-heading"><h2>{t(title)}</h2><Link to={to}>{t('View all')} →</Link></div>
    {items === undefined ? <p>Loading…</p> : items === null ? <p>Currently unavailable.</p> :
      items.length ? children : <p>No entries yet.</p>}
  </section>;
}

export default function HomePage() {
  const { t } = useReading();
  const [data, setData] = useState({});
  const [attempt, setAttempt] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    const load = (key, request, read) => {
      request.then(({ data }) => {
        const result = read(data);
        if (active) setData(prev => ({ ...prev, [key]: result }));
      }).catch(() => {
        if (active) setData(prev => ({ ...prev, [key]: null }));
      });
    };
    load('parties', partyAPI.getAll(), d => [...d].sort((a, b) => (b.totalPromises || 0) - (a.totalPromises || 0)).slice(0, 6));
    load('recent', promiseAPI.getAll({ limit: 5 }), d => {
      const items = d.promises.map(p => ({
        title:p.title, election:p.election, status:p.status, party:p.party?.abbreviation,
      }));
      try { localStorage.setItem('vt.public.recent', JSON.stringify({time:Date.now(),items})); } catch {}
      return d.promises;
    });
    load('stats', promiseAPI.getStats(), d => d);
    return () => { active = false; };
  }, [attempt]);

  function search(event) {
    event.preventDefault();
    const term = event.currentTarget.elements.term.value.trim();
    navigate('/promises' + (term ? '?search=' + encodeURIComponent(term) : ''));
  }

  return <div className="vt-home">
    <section className="vt-hero">
      <div className="vt-wrap">
        <Village />
        <div className="vt-copy">
          <p className="vt-kicker">{t('India’s election promise tracker')}</p>
          <h1>{t('Promises made.')}<br/><em>{t('Promises kept?')}</em></h1>
          <p>{t('Track election promises, check the evidence and compare political parties across India.')}</p>
          <form role="search" onSubmit={search}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="10" cy="10" r="7"/><path d="M15 15L21 21"/>
            </svg>
            <input type="search" name="term" aria-label={t('Search promises')} placeholder={t('Search promises')} />
            <button className="vt-action">{t('Search')}</button>
          </form>
          <div className="vt-topics">{t('Explore')}
            {['Agriculture', 'Education', 'Employment', 'Health'].map(topic =>
              <Link key={topic} to={'/promises?category=' + topic}>{t(topic)}</Link>)}
          </div>
        </div>
      </div>
    </section>
    <div className="vt-wrap">
      <Summary stats={data.stats}/>
      {Object.values(data).includes(null) && <p role="alert" className="vt-alert">
        Some data could not load. <button onClick={() => { setData({}); setAttempt(n => n + 1); }}>Retry</button>
      </p>}
      <Link className="insights-banner" to="/insights">
        <span><strong>{t('Explore the India map')}</strong> {t('Compare promise fulfillment by state, year and party.')}</span>
        <b>{t('View insights')} →</b>
      </Link>
      <div className="vt-columns">
        <Panel title="Latest promises" to="/promises" items={data.recent}>
          {data.recent?.map(p => <Link className="vt-row" key={p._id} to={'/promises/' + p._id}>
            <span><small>{[p.party?.abbreviation, p.election, p.category].filter(Boolean).join(' · ')}</small>{p.title}</span>
            <StatusBadge status={p.status}/>
          </Link>)}
        </Panel>
        <Panel title="Political parties" to="/parties" items={data.parties}>
          {data.parties?.map(p => <Link className="vt-row" key={p._id} to={'/parties/' + p._id}>
            <i style={{ backgroundColor: p.color }} />
            <span>{p.name}<small>{p.abbreviation} · {p.totalPromises ?? 0} promises</small></span>→
          </Link>)}
        </Panel>
      </div>
      <div className="vt-tools">
        <Link to="/manifestos">{t('Read manifestos')} <span>↗</span></Link>
        <Link to="/compare">{t('Compare parties')} <span>↗</span></Link>
        <Link to="/chat">{t('Ask AI about a promise')} <span>↗</span></Link>
      </div>
    </div>
  </div>;
}
