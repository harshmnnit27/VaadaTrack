import React, { useState, useEffect } from 'react';
import { promiseAPI } from '../../services/api';

export function Deadline({ deadline }) {
  if (!deadline) return null;
  const formatted = deadline.date && new Date(deadline.date).toLocaleDateString('en-IN',
    {day:'numeric', month:'short', year:'numeric', timeZone:'Asia/Kolkata'});
  return <p className="text-xs mt-2" style={{color:deadline.needsReview ? 'var(--clay)' : 'var(--text-muted)'}}>
    {deadline.needsDate ? deadline.label + ' · Date needs confirmation' :
      (deadline.elapsed ? 'Deadline passed' : 'Due') + ' · ' + formatted}
    {deadline.inferred && ' (estimated from year)'}
    {deadline.needsReview && ' · Review needed'}
  </p>;
}

export function useDiscovery(ids) {
  const [data,setData] = useState(null);
  const key = ids.join(',');
  useEffect(() => {
    let active = true;
    setData(null);
    if (key) promiseAPI.discover(key.split(',')).then(result => {
      if (active) setData(result.data);
    }).catch(() => { if (active) setData(false); });
    return () => { active = false; };
  },[key]);
  return data;
}

export function FeedStatus({ data }) {
  return <p className="text-xs my-2" role="status">
    {data === false ? 'Source search unavailable. You can still submit evidence manually.' :
      !data ? 'Checking government and news sources…' :
        'Sources checked ' + new Date(data.checkedAt).toLocaleString('en-IN') +
        (data.unavailable.length ? ' · Unavailable feeds: ' + data.unavailable.join(', ') : '')}
  </p>;
}

export function Research({ promise, review, reload }) {
  const data = useDiscovery([promise._id]);
  useEffect(() => {
    if (window.location.hash === '#research') document.getElementById('research')?.scrollIntoView?.();
  }, []);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  async function changeDate(event) {
    event.preventDefault();
    const dueDate = event.currentTarget.elements.dueDate.value;
    if (!window.confirm('Changing the deadline clears the current evidence analysis and any draft. Continue?')) return;
    setSaving(true);
    try {
      await promiseAPI.update(promise._id, {dueDate});
      reload();
    } catch { setError('Unable to change the deadline.'); }
    finally { setSaving(false); }
  }
  const matches = data?.matches?.[promise._id] || [];
  return <section id="research" className="card p-5 mb-4 space-y-3 scroll-mt-24">
    <p className="vt-kicker">Admin review</p>
    <h2 className="text-lg">Suggested sources</h2>
    <p className="text-sm">Open each source and check the election, dates, targets and actual delivery. A topic match alone cannot verify a promise.</p>
    <FeedStatus data={data}/>
    {data && !matches.length && <p>No new matches found.</p>}
    {matches.map(item => <article key={item.url} className="border-t pt-3">
      <p className="text-xs mb-1">{[item.source,item.type,item.date].filter(Boolean).join(' · ')}</p>
      <a className="underline font-medium" href={item.url} target="_blank" rel="noreferrer">{item.title} ↗</a>
      <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
        <span className="text-xs">Matched {item.terms.join(', ')}</span>
        <button className="btn-secondary" onClick={() => review(item)}>Review source</button>
      </div>
    </article>)}
    <form onSubmit={changeDate} className="border-t pt-3 flex flex-wrap gap-2 items-end">
      <label>Confirmed deadline
        <input className="input" type="date" name="dueDate" defaultValue={promise.dueDate || ''}/>
      </label>
      <button className="btn-secondary" disabled={saving}>Save deadline</button>
    </form>
    {error && <p role="alert">{error}</p>}
  </section>;
}
