import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { partyAPI } from '../../services/api';
import { StatusBadge } from '../common';
import { groupBy, scopes } from './data';

export default function RegionParties({ area, records, rows, party, filtered }) {
  const [directory, setDirectory] = useState(null);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    partyAPI.getAll().then(({ data }) => {
      if (active) setDirectory(data);
    }).catch(() => { if (active) setDirectory(false); });
    return () => { active = false; };
  }, [attempt]);

  const name = scopes.get(area);
  const regional = records.filter(p => p.region === area && p.party);
  const parties = new Map(regional.map(p => [p.party._id, p.party]));
  for (const item of directory || []) {
    if (item.state === 'National' || item.state === name || item.states?.includes(name) || parties.has(item._id)) {
      parties.set(item._id, item);
    }
  }
  const promises = new Map(groupBy(rows, p => p.party?._id));
  const list = [...parties.values()].filter(item => !party || item._id === party)
    .sort((a, b) => (promises.get(b._id)?.length || 0) - (promises.get(a._id)?.length || 0)
      || a.name.localeCompare(b.name));
  if (promises.has(undefined)) list.push({ name: 'Unassigned party' });

  return <section id="regional-parties" className="ins-panel ins-directory" aria-label="Regional parties and promises">
    <h2 aria-live="polite">{name} · Parties and promises</h2>
    <p className="ins-note">Includes national parties, parties recognised here and others with local promises. National election promises are excluded.</p>
    <Link className="inline-block underline mt-2" to={'/manifestos?region=' + area}>Browse manifestos for {name} →</Link>
    {directory === null && <p>Loading parties…</p>}
    {directory === false && <p role="alert">Party directory unavailable. Showing tracked records only.{' '}
      <button className="underline" onClick={() => { setDirectory(null); retry(n => n + 1); }}>Retry</button></p>}
    {!list.length && directory && <p>No parties match this selection.</p>}
    <div className="ins-party-list" key={area} tabIndex={0}>
      {list.map(item => {
        const matches = promises.get(item._id) || [];
        return <article key={item._id || 'unknown'}>
          <h3>{item._id ? <Link to={'/parties/' + item._id}>{item.name} ↗</Link> : item.name}</h3>
          <small>{item.state === 'National' ? 'National party · ' : ''}
            {matches.length ? matches.length + (matches.length === 1 ? ' promise' : ' promises')
              : filtered ? 'No matching promises' : 'No local promises tracked yet'}</small>
          {matches.map(p => <Link className="ins-commitment" key={p._id} to={'/promises/' + p._id}>
            <span>{p.title}<small>{p.election}</small></span><StatusBadge status={p.status}/>
          </Link>)}
        </article>;
      })}
    </div>
  </section>;
}
