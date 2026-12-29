import { useReading } from '../context/reading';
import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { partyAPI } from '../services/api';
import PartyCard from '../components/party/PartyCard';
import { LoadingSpinner } from '../components/common';

function jurisdictions(party) {
  if (party.states?.length) return party.states;
  return party.state && party.state !== 'National' ? [party.state] : [];
}

const searchable = text => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export default function PartiesPage() {
  const { t, lang } = useReading();
  const [parties, setParties] = useState(null);
  const [params, setParams] = useSearchParams();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    partyAPI.getAll().then(({ data }) => {
      if (active) setParties(data);
    }).catch(() => { if (active) setParties(false); });
    return () => { active = false; };
  }, [attempt]);

  if (parties === null) return <div className="py-20 flex justify-center"><LoadingSpinner /></div>;
  if (!parties) return <p className="vt-wrap py-10" role="alert">Could not load parties.{' '}
    <button className="underline" onClick={() => { setParties(null); setAttempt(n => n + 1); }}>Retry</button></p>;

  const query = params.get('q') || '';
  const state = params.get('state') || '';
  const type = state ? 'state' : params.get('type') || 'all';
  const states = [...new Set(parties.flatMap(jurisdictions))].sort();
  const national = parties.filter(p => !jurisdictions(p).length);
  const regional = parties.filter(p => jurisdictions(p).length);
  const tabs = [['all', 'All parties', parties.length], ['national', 'National', national.length],
    ['state', 'State parties', regional.length]];
  function change(key, value) {
    const next = new URLSearchParams(params);
    if (key === 'type') next.delete('state');
    if (key === 'state') next.set('type', 'state');
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: key === 'q' });
  }

  function section(title, list) {
    const rows = list.filter(p => (!state || jurisdictions(p).includes(state)) &&
      [p.name, p.abbreviation, ...jurisdictions(p)].some(value => searchable(value).includes(searchable(query))));
    return rows.length ? <section className="my-8">
      <h2 className="text-xl mb-4">{t(title)} · {rows.length}</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {rows.map(p => <PartyCard key={p._id} party={p}/>)}
      </div>
    </section> : null;
  }

  const nationalList = type !== 'state' && section('National parties', national);
  const stateList = type !== 'national' && section(state || 'State parties', regional);
  return <div className="vt-wrap py-10">
    <p className="vt-kicker">India · Party directory</p>
    <h1 className="my-4 text-4xl" style={{ fontFamily: 'Georgia, serif', color: 'var(--ink)' }}>{t('Political parties')}</h1>
    <p className="mb-6" style={{ color: 'var(--text-muted)' }}>
      Browse {parties.length} parties across {states.length} states and union territories. Each party appears once.
    </p>
    <div className="card p-4 space-y-4">
      <div className="flex flex-wrap gap-3">
        <input type="search" className="input flex-1 min-w-[200px]" aria-label="Search parties"
          placeholder={lang === 'en' ? 'Search by party, abbreviation or state' : t('Search parties')} value={query} onChange={e => change('q', e.target.value)}/>
        <select className="select sm:max-w-xs" aria-label="State or union territory" value={state}
          onChange={e => change('state', e.target.value)}>
          <option value="">All states and union territories</option>
          {states.map(name => <option key={name}>{name}</option>)}
        </select>
      </div>
      <div className="flex flex-wrap gap-2 items-center">
        {tabs.map(([key, label, count]) => <button key={key} aria-pressed={type === key}
          className={type === key ? 'vt-action' : 'rounded-lg border px-4 py-2'}
          onClick={() => change('type', key)}>{t(label)} · {count}</button>)}
        {(query || type !== 'all') && <button className="ml-auto underline" onClick={() => setParams({})}>{t('Reset')}</button>}
      </div>
    </div>
    {nationalList}{stateList}
    {!nationalList && !stateList && <p role="status" className="py-10 text-center">No parties match these filters.</p>}
    <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
      Directory snapshot from election notifications and reports. For current recognition and merger orders, see the{' '}
      <a className="underline" href="https://www.eci.gov.in/list-of-political-parties/" target="_blank" rel="noreferrer">Election Commission of India</a>.
    </p>
  </div>;
}
