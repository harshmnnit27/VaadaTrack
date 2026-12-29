import { Deadline, useDiscovery, FeedStatus } from '../components/promise/Verification';
import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api, { partyAPI, promiseAPI, aiAPI, manifestoAPI } from '../services/api';
import { LoadingSpinner, StatusBadge, CategoryBadge } from '../components/common';

const tabs = {
  overview: 'Overview', operations: 'Monitoring', parties: 'Parties', promises: 'Promises', evidence: 'Evidence',
  'extract-ai': 'Extract promises', 'analyze-ai': 'Analyze AI',
};

function Monitoring() {
  const [stats, setStats] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const { data } = await api.get('/metrics');
        if (active) { setStats(data); setFailed(false); }
      } catch {
        if (active) setFailed(true);
      }
    };
    load();
    const timer = setInterval(load, 30000);
    return () => { active = false; clearInterval(timer); };
  }, []);
  if (failed) return <p role="alert">Monitoring unavailable. Retrying in 30 seconds.</p>;
  if (!stats) return <LoadingSpinner />;
  return <section>
    <h2 className="text-xl mb-2">API activity</h2>
    <p>Current server process since startup · Refreshes every 30 seconds</p>
    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 mt-5">
      {Object.entries({
        'Uptime (minutes)': Math.floor(stats.uptime / 60), 'Memory (MB)': stats.rssMB,
        'Completed requests': stats.requests, 'Server errors': stats.errors,
        'Rate limited': stats.limited, 'Public cache hits': stats.hits,
        'Public cache misses': stats.misses, 'Indexing jobs outstanding': stats.indexing.pending,
        'Indexing failures': stats.indexing.failed,
      }).map(([label, value]) => <div key={label} className="card p-5">
        <dt>{label}</dt><dd className="text-3xl font-semibold mt-2">{value}</dd>
      </div>)}
    </dl>
  </section>;
}

function Overview({ open }) {
  const [counts, setCounts] = useState({});
  useEffect(() => {
    let active = true;
    const load = (key, request, read) => request.then(({ data }) => read(data))
      .catch(() => 'Unavailable')
      .then(value => { if (active) setCounts(prev => ({ ...prev, [key]: value })); });
    load('evidence', promiseAPI.getPendingEvidence(), d => d.length);
    load('analyze-ai', promiseAPI.getAll({ review: 'pending', limit: 1 }), d => d.total);
    load('promises', promiseAPI.getStats(), d => d.total);
    load('parties', partyAPI.getAll(), d => d.length);
    return () => { active = false; };
  }, []);
  return <>
    <h2 className="text-xl mb-4">Review queue</h2>
    <div className="vt-queue">
      {Object.entries({ evidence: 'Evidence awaiting review', 'analyze-ai': 'Private AI drafts',
        promises: 'Published promises', parties: 'Political parties' }).map(([key, label]) =>
        <button key={key} onClick={() => open(key)}>
          {label} <span className="float-right">→</span><strong>{counts[key] ?? '…'}</strong>
        </button>)}
    </div>
    <div className="vt-tools">
      <Link to="/manifestos">Upload manifesto <span>↗</span></Link>
      <button onClick={() => open('extract-ai')}>Extract promises →</button>
    </div>
  </>;
}

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState('overview');
  const [queue, setQueue] = useState(false);
  const { loading, isAdmin } = useAuth();
  if (loading || !isAdmin) return null;

  return (
    <div className="vt-wrap vt-admin">
      <p className="vt-kicker">Administration</p>
      <h1>Dashboard</h1>
      <nav aria-label="Dashboard sections">
        {Object.entries(tabs).map(([key, label]) =>
          <button key={key} aria-pressed={activeTab === key}
            onClick={() => { setQueue(false); setActiveTab(key); }}>{label}</button>)}
      </nav>
      {activeTab === 'operations' && <Monitoring />}
      {activeTab === 'overview' && <Overview open={key => { setQueue(true); setActiveTab(key); }} />}
      {activeTab === 'parties' && <ManageParties />}
      {activeTab === 'promises' && <ManagePromises />}
      {activeTab === 'evidence' && <ModerateEvidence />}
      {activeTab === 'extract-ai' && <ExtractPromises />}
      {activeTab === 'analyze-ai' && <AnalyzePromises key={String(queue)} queue={queue} />}
    </div>
  );
}

/* ── Manage Parties ── */
function ManageParties() {
  const [parties, setParties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: '', abbreviation: '', founded: '', ideology: '', color: '#1e3a5f', state: 'National', description: '' });
  const [editId, setEditId] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoading(true);
    partyAPI.getAll().then(r => setParties(r.data)).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      if (editId) await partyAPI.update(editId, form);
      else await partyAPI.create(form);
      setForm({ name: '', abbreviation: '', founded: '', ideology: '', color: '#1e3a5f', state: 'National', description: '' });
      setEditId(null);
      load();
    } catch (e) { alert(e.response?.data?.message || 'Save failed'); }
    finally { setSaving(false); }
  };

  const handleEdit = (p) => {
    setEditId(p._id);
    setForm({ name: p.name, abbreviation: p.abbreviation, founded: p.founded || '', ideology: p.ideology || '', color: p.color || '#1e3a5f', state: p.states?.length ? p.states.join(', ') : p.state || 'National', description: p.description || '' });
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this party?')) return;
    await partyAPI.delete(id);
    load();
  };

  return (
    <div>
      {/* Form */}
      <div className="card p-5 mb-6">
        <h2 className="font-semibold mb-4" style={{ color: 'var(--text)' }}>{editId ? 'Edit Party' : 'Add New Party'}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-3">
          {[
            { key: 'name', placeholder: 'Full Party Name*' },
            { key: 'abbreviation', placeholder: 'Abbreviation (BJP, INC)*' },
            { key: 'founded', placeholder: 'Founded Year' },
            { key: 'ideology', placeholder: 'Ideology' },
            { key: 'state', placeholder: 'National or comma-separated states' },
          ].map(f => (
            <input key={f.key} placeholder={f.placeholder} value={form[f.key]}
              onChange={e => setForm({ ...form, [f.key]: e.target.value })}
              className="input" />
          ))}
          <div className="flex items-center gap-2">
            <label className="text-sm" style={{ color: 'var(--text-soft)' }}>Party Color:</label>
            <input type="color" value={form.color} onChange={e => setForm({ ...form, color: e.target.value })}
              className="h-9 w-16 rounded cursor-pointer" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border)' }} />
          </div>
        </div>
        <textarea placeholder="Description" rows={2} value={form.description}
          onChange={e => setForm({ ...form, description: e.target.value })}
          className="input mb-3" />
        <div className="flex gap-2">
          <button onClick={handleSave} disabled={saving || !form.name || !form.abbreviation} className="btn-primary disabled:opacity-60">
            {saving ? 'Saving...' : editId ? 'Update Party' : 'Add Party'}
          </button>
          {editId && <button onClick={() => { setEditId(null); setForm({ name: '', abbreviation: '', founded: '', ideology: '', color: '#1e3a5f', state: 'National', description: '' }); }} className="btn-secondary">Cancel</button>}
        </div>
      </div>

      {/* List */}
      {loading ? <LoadingSpinner /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead style={{ backgroundColor: 'var(--bg-muted)', borderBottom: '1px solid var(--border)' }}>
              <tr>
                {['Party', 'Abbreviation', 'State', 'Promises', 'Actions'].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold" style={{ color: 'var(--text-soft)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {parties.map(p => (
                <tr key={p._id} className="transition-colors hover:bg-[rgba(200,225,255,0.02)]">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full flex-shrink-0" style={{ backgroundColor: p.color }} />
                      <span className="font-medium" style={{ color: 'var(--text)' }}>{p.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3" style={{ color: 'var(--text-muted)' }}>{p.abbreviation}</td>
                  <td className="px-4 py-3" style={{ color: 'var(--text-muted)' }}>{p.states?.length ? p.states.join(', ') : p.state}</td>
                  <td className="px-4 py-3" style={{ color: 'var(--text-muted)' }}>{p.totalPromises || 0}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button onClick={() => handleEdit(p)} className="text-xs hover:underline" style={{ color: 'var(--primary)' }}>Edit</button>
                      <button onClick={() => handleDelete(p._id)} className="text-xs text-red-500 hover:underline">Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ── Manage Promises ── */
function ManagePromises() {
  const [promises, setPromises] = useState([]);
  const [parties, setParties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ party: '', election: '', year: new Date().getFullYear(), title: '', description: '', category: 'Other', status: 'Pending' });
  const [saving, setSaving] = useState(false);

  const CATEGORIES = ['Agriculture', 'Economy', 'Defence', 'Education', 'Health', 'Infrastructure', 'Employment', 'Environment', 'Social Welfare', 'Taxation', 'Governance', 'Technology', 'Other'];
  const STATUSES = ['Fulfilled', 'Partially Fulfilled', 'Pending', 'Broken', 'In Progress', 'Unverifiable'];

  const load = () => {
    setLoading(true);
    Promise.all([promiseAPI.getAll({ limit: 50 }), partyAPI.getAll()])
      .then(([pr, pa]) => { setPromises(pr.data.promises || []); setParties(pa.data); })
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const handleSave = async () => {
    if (!form.party || !form.title || !form.description || !form.election) return alert('Fill required fields');
    setSaving(true);
    try {
      await promiseAPI.create({ ...form, year: parseInt(form.year) });
      setForm({ party: '', election: '', year: new Date().getFullYear(), title: '', description: '', category: 'Other', status: 'Pending' });
      load();
    } catch (e) { alert(e.response?.data?.message || 'Save failed'); }
    finally { setSaving(false); }
  };

  const handleStatusChange = async (id, status) => {
    await promiseAPI.update(id, { status });
    load();
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this promise?')) return;
    await promiseAPI.delete(id);
    load();
  };

  return (
    <div>
      {/* Add form */}
      <div className="card p-5 mb-6">
        <h2 className="font-semibold mb-4" style={{ color: 'var(--text)' }}>Add Promise</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
          <select value={form.party} onChange={e => setForm({ ...form, party: e.target.value })} className="select">
            <option value="">Select Party*</option>
            {parties.map(p => <option key={p._id} value={p._id}>{p.name}</option>)}
          </select>
          <input placeholder="Election (e.g. Lok Sabha 2024)*" value={form.election}
            onChange={e => setForm({ ...form, election: e.target.value })} className="input" />
          <input placeholder="Promise Title*" value={form.title}
            onChange={e => setForm({ ...form, title: e.target.value })} className="input" />
          <input type="number" placeholder="Year" value={form.year}
            onChange={e => setForm({ ...form, year: e.target.value })} className="input" />
          <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} className="select">
            {CATEGORIES.map(c => <option key={c}>{c}</option>)}
          </select>
          <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })} className="select">
            {STATUSES.map(s => <option key={s}>{s}</option>)}
          </select>
        </div>
        <textarea placeholder="Full description of the promise*" rows={3} value={form.description}
          onChange={e => setForm({ ...form, description: e.target.value })} className="input mb-3" />
        <button onClick={handleSave} disabled={saving} className="btn-primary disabled:opacity-60">
          {saving ? 'Saving...' : 'Add Promise'}
        </button>
      </div>

      {/* List */}
      {loading ? <LoadingSpinner /> : (
        <div className="space-y-2">
          {promises.map(p => (
            <div key={p._id} className="card p-4 flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <span className="font-medium text-sm truncate" style={{ color: 'var(--text)' }}>{p.title}</span>
                  <StatusBadge status={p.status} />
                  <CategoryBadge category={p.category} />
                </div>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{p.party?.abbreviation} · {p.election}</p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <select value={p.status} onChange={e => handleStatusChange(p._id, e.target.value)}
                  className="text-xs rounded px-2 py-1 focus:outline-none" style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text)', border: '1px solid var(--border)' }}>
                  {['Fulfilled', 'Partially Fulfilled', 'Pending', 'Broken', 'In Progress', 'Unverifiable'].map(s => <option key={s}>{s}</option>)}
                </select>
                <button onClick={() => handleDelete(p._id)} className="text-xs text-red-500 hover:underline">Del</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Moderate Pending Evidence ── */
function ModerateEvidence() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const load = () => {
    setLoading(true);
    promiseAPI.getPendingEvidence()
      .then(r => setItems(r.data || []))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const handleAction = async (promiseId, evidenceId, action) => {
    setBusyId(evidenceId);
    try {
      if (action === 'delete') {
        if (!window.confirm('Delete this submitted evidence?')) {
          setBusyId(null);
          return;
        }
        await promiseAPI.deleteEvidence(promiseId, evidenceId);
      } else {
        await promiseAPI.reviewEvidence(promiseId, evidenceId, action);
      }
      setItems(prev => prev.filter(item => item.evidence._id !== evidenceId));
    } catch (e) {
      alert(e.response?.data?.message || 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <div className="rounded-lg p-4 mb-5 text-sm border" style={{ backgroundColor: 'rgba(245,158,11,0.08)', borderColor: 'rgba(245,158,11,0.2)', color: 'var(--text-soft)' }}>
        <strong style={{ color: '#f59e0b' }}>Evidence Moderation Queue</strong> — Review user-submitted sources before they appear publicly and feed into AI promise verification.
      </div>

      {loading ? <LoadingSpinner /> : items.length === 0 ? (
        <div className="card p-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          No pending evidence submissions. You&apos;re all caught up!
        </div>
      ) : (
        <div className="space-y-3">
          {items.map(({ promiseId, promiseTitle, election, party, evidence }) => (
            <div key={evidence._id} className="card p-4">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="font-semibold text-sm" style={{ color: 'var(--text)' }}>{evidence.title}</span>
                    <span className="text-[11px] px-1.5 py-0.5 rounded capitalize" style={{ backgroundColor: 'var(--bg-muted)', color: 'var(--text-soft)' }}>
                      {(evidence.type || 'news').replace('_', ' ')}
                    </span>
                  </div>
                  {evidence.description && (
                    <p className="text-xs mb-2" style={{ color: 'var(--text-soft)' }}>{evidence.description}</p>
                  )}
                  <div className="flex items-center gap-3 flex-wrap text-xs" style={{ color: 'var(--text-muted)' }}>
                    <Link to={`/promises/${promiseId}`} className="hover:underline" style={{ color: 'var(--primary)' }}>
                      {party?.abbreviation ? `${party.abbreviation} · ` : ''}{promiseTitle} ({election})
                    </Link>
                    {evidence.url && (
                      <a href={evidence.url} target="_blank" rel="noopener noreferrer" className="hover:underline" style={{ color: '#10b981' }}>
                        {evidence.source || 'Open Link'} →
                      </a>
                    )}
                    {evidence.submittedBy?.name && (
                      <span>Submitted by {evidence.submittedBy.name}</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    disabled={busyId === evidence._id}
                    onClick={() => handleAction(promiseId, evidence._id, 'approved')}
                    className="text-xs px-3 py-1.5 rounded font-medium text-white disabled:opacity-50"
                    style={{ backgroundColor: '#10b981' }}
                  >
                    Approve
                  </button>
                  <button
                    disabled={busyId === evidence._id}
                    onClick={() => handleAction(promiseId, evidence._id, 'rejected')}
                    className="text-xs px-3 py-1.5 rounded font-medium text-white disabled:opacity-50"
                    style={{ backgroundColor: '#f59e0b' }}
                  >
                    Reject
                  </button>
                  <button
                    disabled={busyId === evidence._id}
                    onClick={() => handleAction(promiseId, evidence._id, 'delete')}
                    className="text-xs text-red-500 hover:underline disabled:opacity-50"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── AI: Extract Promises from Manifesto ── */
function ExtractPromises() {
  const [manifestos, setManifestos] = useState([]);
  const [selectedId, setSelectedId] = useState(() => localStorage.getItem('vt_ai_manifesto') || '');
  const [category, setCategory] = useState(() => localStorage.getItem('vt_ai_category') || '');
  const [loading, setLoading] = useState(false);
  const [pendingPromises, setPendingPromises] = useState(() => {
    const saved = localStorage.getItem('vt_ai_promises');
    return saved ? JSON.parse(saved) : [];
  });
  const [savingStatus, setSavingStatus] = useState({});
  const [previewLimit, setPreviewLimit] = useState(20);

  useEffect(() => {
    localStorage.setItem('vt_ai_promises', JSON.stringify(pendingPromises));
  }, [pendingPromises]);

  useEffect(() => {
    localStorage.setItem('vt_ai_manifesto', selectedId);
  }, [selectedId]);

  useEffect(() => {
    localStorage.setItem('vt_ai_category', category);
  }, [category]);

  useEffect(() => {
    manifestoAPI.getAll().then(r => setManifestos(r.data.filter(m => m.status === 'indexed'))).catch(() => {});
  }, []);

  const handle = async method => {
    if (!selectedId) return alert('Select a manifesto');
    setPreviewLimit(20); setLoading(true); setPendingPromises([]); setSavingStatus({});
    try {
      const { data } = await aiAPI.extractPromises(selectedId, category || undefined, method);
      if (!data.promises?.length) alert('No new candidates found. Check the original PDF or try another category.');
      setPendingPromises(data.promises || []);
    } catch (e) { alert('Error: ' + (e.response?.data?.message || e.message)); }
    finally { setLoading(false); }
  };

  const editDraft = (index, changes) => setPendingPromises(prev =>
    prev.map((item, i) => i === index ? { ...item, ...changes } : item));

  const handleAdd = async (promise) => {
    setSavingStatus(prev => ({...prev, [promise.title]: 'saving'}));
    try {
      await promiseAPI.create(promise);
      setPendingPromises(prev => prev.filter(item => item !== promise));
    } catch (e) {
      alert('Error adding promise: ' + (e.response?.data?.message || e.message));
      setSavingStatus(prev => ({...prev, [promise.title]: 'error'}));
    }
  };

  const handleDiscard = (index) => {
    setPendingPromises(prev => prev.filter((_, i) => i !== index));
  };

  return (
    <div className="max-w-2xl">
      <div className="card p-5">
        <h2 className="font-semibold mb-4" style={{ color: 'var(--text)' }}>🤖 AI: Extract Promises from Manifesto</h2>
        <p className="text-sm mb-4" style={{ color: 'var(--text-muted)' }}>Choose an indexed PDF for exact excerpts or use AI suggestions. Check each pledge and category against the source before publishing.</p>

        <div className="space-y-3 mb-4">
          <select value={selectedId} onChange={e => setSelectedId(e.target.value)} className="select">
            <option value="">Select Manifesto</option>
            {manifestos.map(m => <option key={m._id} value={m._id}>{m.party?.name} — {m.election}</option>)}
          </select>
          <select value={category} onChange={e => setCategory(e.target.value)} className="select">
            <option value="">All Categories (recommended)</option>
            {['Agriculture', 'Economy', 'Education', 'Health', 'Employment', 'Infrastructure'].map(c => <option key={c}>{c}</option>)}
          </select>
        </div>

        <button type="button" disabled={loading || !selectedId} className="btn-secondary mb-3" onClick={() => handle('excerpts')}>Preview exact PDF excerpts</button>
        <button onClick={() => handle('ai')} disabled={loading || !selectedId} className="btn-primary disabled:opacity-60 flex items-center gap-2">
          {loading ? <><LoadingSpinner size="sm" /> Extracting...</> : '🤖 Extract Promises (Preview)'}
        </button>
      </div>

      {pendingPromises.length > 0 && (
        <div className="mt-6">
          <div className="flex items-center gap-2 mb-4">
            <h3 className="font-semibold text-gray-900">Pending Verification</h3>
            <span className="bg-yellow-100 text-yellow-800 text-xs px-2 py-0.5 rounded-full font-medium">{pendingPromises.length} Found</span>
          </div>
          
          <div className="space-y-3">
            {pendingPromises.slice(0, previewLimit).map((p, index) => (
              <div key={p.description + index} className={`card p-4 border ${p.isDuplicate ? 'border-red-200 bg-red-50/30' : 'border-yellow-200 bg-yellow-50/30'}`}>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      {p.sourcePage ? <input className="input" aria-label="Promise title" value={p.title}
                        disabled={savingStatus[p.title] === 'saving'}
                        onChange={e => editDraft(index, { title: e.target.value })}/> :
                        <h4 className="font-medium text-sm">{p.title}</h4>}
                      {p.isDuplicate && (
                        <span className="bg-red-100 text-red-800 text-[10px] uppercase font-bold px-1.5 py-0.5 rounded">
                          Duplicate
                        </span>
                      )}
                    </div>
                    <p className="text-sm mb-2">{p.description}</p>
                    {p.sourcePage && <a className="underline" href={`${process.env.REACT_APP_API_URL || '/api'}/manifestos/${p.manifesto}/pdf#page=${p.sourcePage}`} target="_blank" rel="noreferrer">Check original PDF · page {p.sourcePage} ↗</a>}
                    <div className="flex items-center gap-2">
                      {p.sourcePage ? <select className="select" aria-label="Promise category" value={p.category}
                        disabled={savingStatus[p.title] === 'saving'}
                        onChange={e => editDraft(index, {category:e.target.value})}>
                        {['Agriculture','Economy','Defence','Education','Health','Infrastructure','Employment','Environment',
                          'Social Welfare','Taxation','Foreign Policy','Governance','Technology','Other'].map(c => <option key={c}>{c}</option>)}
                      </select> : <CategoryBadge category={p.category} />}
                      <span className="text-xs text-gray-500">{p.partyAbbreviation} · {p.election}</span>
                    </div>
                    {p.isDuplicate && (
                      <p className="text-xs text-red-600 mt-2 font-medium">
                        ⚠️ High similarity to: "{p.duplicateOf}"
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col gap-2 flex-shrink-0">
                    <button 
                      onClick={() => handleAdd(p)}
                      disabled={!p.title.trim() || savingStatus[p.title] === 'saving' || p.isDuplicate}
                      className="text-xs bg-green-600 hover:bg-green-700 text-white px-3 py-1.5 rounded font-medium disabled:opacity-50 transition-colors">
                      {savingStatus[p.title] === 'saving' ? 'Adding...' : p.isDuplicate ? 'Already in DB' : 'Approve and publish'}
                    </button>
                    <button 
                      onClick={() => handleDiscard(index)}
                      disabled={savingStatus[p.title] === 'saving'}
                      className="text-xs bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 px-3 py-1.5 rounded font-medium disabled:opacity-50 transition-colors">
                      Discard
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {previewLimit < pendingPromises.length &&
            <button className="btn-secondary mt-4" onClick={() => setPreviewLimit(n => n + 20)}>Show more candidates</button>}
        </div>
      )}
    </div>
  );
}

/* ── AI: Bulk Analyze Promises ── */
function AnalyzePromises({ queue }) {
  const [promises, setPromises] = useState([]);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState({});
  const [pending, setPending] = useState(queue);
  const discovery = useDiscovery(pending ? [] : promises.map(p => p._id));
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    promiseAPI.getAll({ page, limit: 30, review: pending ? 'pending' : undefined })
      .then(({ data }) => {
        if (!active) return;
        setPromises(data.promises);
        setPages(data.pages);
      })
      .catch(() => { if (active) setError('Unable to load promises.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, pending]);

  const analyze = async (id) => {
    setAnalyzing(prev => ({ ...prev, [id]: true }));
    try {
      await aiAPI.analyzePromise(id);
      navigate('/promises/' + id);
    } catch (e) {
      alert(e.response?.data?.message || e.message);
    } finally {
      setAnalyzing(prev => ({ ...prev, [id]: false }));
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-sm">AI recommendations use approved evidence. Review the draft on the promise page before publishing.</p>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={pending} onChange={e => { setPage(1); setPending(e.target.checked); }} />
        Awaiting review only
      </label>
      {!pending && promises.length > 0 && <FeedStatus data={discovery}/>}
      {loading ? <LoadingSpinner /> : error ? <p role="alert">{error}</p> : (
        <>
          {!promises.length && <p>{pending ? 'No drafts awaiting review.' : 'No promises found.'}</p>}
          {promises.map(p => (
            <div key={p._id} className="card p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex-1">
                <Link className="font-medium text-sm hover:underline" to={'/promises/' + p._id}>{p.title}</Link>
                <div className="text-xs mt-1">{p.party?.abbreviation} · {p.election} · <StatusBadge status={p.status} /></div>
              </div>
              <div>
                <Deadline deadline={p.deadline}/>
                {!pending && <Link className="underline text-xs" to={'/promises/' + p._id + '#research'}>
                  Review sources {discovery && '(' + (discovery.matches[p._id]?.length || 0) + ')'}
                </Link>}
              </div>
              {pending ? <Link className="btn-primary"  to={'/promises/' + p._id}>Review draft</Link> : (
                <button className="btn-primary" disabled={analyzing[p._id]} onClick={() => analyze(p._id)}>
                  {analyzing[p._id] ? 'Analyzing…' : 'Analyze'}
                </button>
              )}
            </div>
          ))}
          {pages > 1 && (
            <div className="flex items-center gap-4">
              <button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
              <span>{page} / {pages}</span>
              <button disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
