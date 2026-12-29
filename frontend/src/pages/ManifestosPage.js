import { useReading } from '../context/reading';
import { publisher } from '../components/common/provenance';
import { regions, regionFor } from '../components/insights/data';
import React, { useState, useEffect, useCallback } from 'react';
import { manifestoAPI, partyAPI, aiAPI } from '../services/api';
import { LoadingSpinner, EmptyState, CategoryBadge } from '../components/common';
import CitationList from '../components/common/CitationList';
import { useAuth } from '../context/AuthContext';
import ReactMarkdown from 'react-markdown';

function Language({ value, change }) {
  return <label className="block text-sm my-3">OCR language
    <select value={value} onChange={e => change(e.target.value)} className="select mt-1">
      <option value="eng">English</option>
      <option value="hin">Hindi + English</option>
      <option value="tam">Tamil + English</option>
      <option value="tel">Telugu + English</option>
    </select>
  </label>;
}

export default function ManifestosPage() {
  const { t, lite } = useReading();
  const { isAdmin } = useAuth();
  const [manifestos, setManifestos] = useState([]);
  const [parties, setParties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [region, setRegion] = useState(() => new URLSearchParams(window.location.search).get('region') || '');
  const visible = manifestos.filter(m => (isAdmin || !m.needsSource) &&
    (!region || regionFor(m.election) === region));
  const indexedRegions = new Set(manifestos.filter(m => m.status === 'indexed' && m.sourceUrl)
    .map(m => regionFor(m.election)).filter(code => regions.some(([id]) => code === id)));
  const [selected, setSelected] = useState(null);
  const [query, setQuery] = useState('');
  const [answer, setAnswer] = useState(null);
  const [asking, setAsking] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  // Upload form
  const [showUpload, setShowUpload] = useState(false);
  const [form, setForm] = useState({ partyId: '', election: '', year: '', electionType: 'Lok Sabha', text: '' });
  const [uploading, setUploading] = useState(false);
  const [uploadMethod, setUploadMethod] = useState('text');
  const [catalogue, setCatalogue] = useState(null);
  const [entry, setEntry] = useState(null);
  const [language, setLanguage] = useState('eng');
  const [retryLanguage, setRetryLanguage] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);

  const refreshManifestos = useCallback(async () => {
    const { data } = await manifestoAPI.getAll();
    const list = data || [];
    setManifestos(list);
    setSelected(prev => (prev ? list.find(m => m._id === prev._id) || null : null));
  }, []);

  useEffect(() => {
    Promise.all([manifestoAPI.getAll(), partyAPI.getAll()])
      .then(([m, p]) => { setManifestos(m.data || []); setParties(p.data || []); })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  // Auto-poll while any manifesto is still processing
  const hasProcessing = manifestos.some(m => m.status === 'processing');
  useEffect(() => {
    if (!hasProcessing) return;
    const timer = setInterval(() => {
      refreshManifestos().catch(() => {});
    }, lite ? 60000 : 5000);
    return () => clearInterval(timer);
  }, [hasProcessing, refreshManifestos, lite]);

  useEffect(() => {
    if (uploadMethod !== 'sansad' || !isAdmin) return;
    setCatalogue(null);
    setEntry(null);
    setConfirmed(false);
    manifestoAPI.sansad().then(r => setCatalogue(r.data)).catch(() => setCatalogue([]));
  }, [uploadMethod, isAdmin]);

  function pickDocument(id) {
    const item = catalogue.find(d => d.id === id);
    setEntry(item);
    setConfirmed(false);
    if (!item) return;
    setLanguage(item.language);
    const party = parties.find(p => p.abbreviation === item.abbreviation || item.party.toLowerCase() === p.name.toLowerCase() ||
      item.party.includes('(' + p.abbreviation + ')'));
    setForm(prev => ({ ...prev, partyId: party?._id || '', year: item.year,
      election: item.election || '', electionType: item.electionType || (item.label.includes('Delhi') ? 'State Assembly' : 'Lok Sabha') }));
  }

  const handleReindex = async (id) => {
    setActionBusy(true);
    try {
      await manifestoAPI.reindex(id, retryLanguage || selected?.ocrLanguage);
      await refreshManifestos();
    } catch (e) {
      alert('Reindex failed: ' + (e.response?.data?.message || e.message));
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteManifesto = async (id) => {
    if (!window.confirm('Delete this manifesto permanently?')) return;
    setActionBusy(true);
    try {
      await manifestoAPI.delete(id);
      setSelected(null);
      setAnswer(null);
      await refreshManifestos();
    } catch (e) {
      alert('Delete failed: ' + (e.response?.data?.message || e.message));
    } finally {
      setActionBusy(false);
    }
  };

  const getPartyName = (m) => {
    const partyId = m.party?._id || m.party;
    const found = parties.find(p => p._id === partyId);
    return found?.name || `Unknown (${partyId})`;
  };

  const handleAsk = async () => {
    if (!selected || !query.trim()) return;
    setAsking(true);
    setAnswer(null);
    try {
      const { data } = await aiAPI.askManifesto(selected._id, query);
      setAnswer(data);
    } catch (e) { setAnswer({ answer: 'Error: ' + (e.response?.data?.message || e.message) }); }
    finally { setAsking(false); }
  };

  const handleUploadText = async () => {
    if (!form.partyId || !form.election || !form.year || !form.text) return alert('Fill all fields');
    setUploading(true);
    try {
      await manifestoAPI.addText(form);
      alert('Manifesto submitted! Processing in background...');
      setShowUpload(false);
      // Refresh
      const { data } = await manifestoAPI.getAll();
      setManifestos(data);
    } catch (e) { alert('Upload failed: ' + (e.response?.data?.message || e.message)); }
    finally { setUploading(false); }
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.type !== 'application/pdf') {
      alert('Please select a valid PDF file.');
      setSelectedFile(null);
      e.target.value = null; // reset
      return;
    }
    setSelectedFile(file);
  };

  const handleUploadPDF = async () => {
    const importing = uploadMethod === 'sansad';
    if (!form.partyId || !form.election.trim() || !form.year || (importing ? !entry || !confirmed : !selectedFile)) {
      return alert('Select the document and confirm the party, election and year.');
    }
    setUploading(true);
    try {
      const fields = { partyId: form.partyId, election: form.election, year: form.year,
        electionType: form.electionType, ocrLanguage: language };
      let result;
      if (importing) {
        result = await manifestoAPI.importSansad({ ...fields, entryId: entry.id });
      } else {
        const payload = new FormData();
        Object.entries(fields).forEach(([key, value]) => payload.append(key, value));
        payload.append('pdf', selectedFile);
        result = await manifestoAPI.uploadPDF(payload);
      }
      setShowUpload(false);
      setSelectedFile(null);
      setEntry(null);
      setConfirmed(false);
      setAnswer(null);
      setRetryLanguage('');
      const { data } = await manifestoAPI.getAll();
      setManifestos(data);
      setSelected(data.find(m => m._id === result.data._id) || null);
    } catch (e) { alert('Upload failed: ' + (e.response?.data?.message || e.message)); }
    finally { setUploading(false); }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold mb-1" style={{ color: 'var(--text)' }}>{t('Election Manifestos')}</h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Explore original documents and ask questions with page citations.</p>
        </div>
        {isAdmin && (
          <button onClick={() => setShowUpload(!showUpload)} className="btn-primary">
            + Add Manifesto
          </button>
        )}
      </div>

      {!loading && <section className="card p-4 mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg">State manifesto coverage</h2>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>{indexedRegions.size} of {regions.length} states and union territories have indexed documents with source links.</p>
        </div>
        <select aria-label="Manifesto region" className="select sm:max-w-xs" value={region}
          onChange={e => {
            const url = new URL(window.location.href);
            if (e.target.value) url.searchParams.set('region', e.target.value);
            else url.searchParams.delete('region');
            window.history.replaceState(window.history.state, '', url);
            setRegion(e.target.value); setSelected(null); setAnswer(null);
          }}>
          <option value="">All elections</option>
          <option value="national">National elections</option>
          {[...regions].sort((a,b) => a[1].localeCompare(b[1])).map(([code,name]) =>
            <option key={code} value={code}>{name} ({manifestos.filter(m => regionFor(m.election) === code).length})</option>)}
          <option value="other">Unclassified</option>
        </select>
      </section>}
      {/* Upload form */}
      {showUpload && isAdmin && (
        <div className="card p-5 mb-6">
          <h2 className="font-semibold mb-4" style={{ color: 'var(--text)' }}>Add Manifesto</h2>
          <div className="flex flex-wrap gap-3 mb-4">
            {Object.entries({ sansad: 'Import official PDF', pdf: 'Upload PDF', text: 'Paste text' }).map(([key, title]) =>
              <button key={key} disabled={uploading} aria-pressed={uploadMethod === key}
                className={uploadMethod === key ? 'vt-action' : 'btn-secondary'} onClick={() => setUploadMethod(key)}>{title}</button>)}
          </div>
          {uploadMethod === 'sansad' && <div className="mb-4 space-y-2">
            <p>Choose a document from Digital Sansad or a listed party website.</p>
            {catalogue && !catalogue.some(item => item.publisher === 'Digital Sansad') && <p role="alert">Digital Sansad is unavailable. Only party sources are listed.</p>}
            <a className="underline" href="https://sansad.in/ls/library/manifestos" target="_blank" rel="noopener noreferrer">Parliament Library catalogue ↗</a>
            {!catalogue ? <p>Loading catalogue…</p> : !catalogue.length ?
              <p role="alert">Catalogue unavailable. Try again later or upload the PDF directly.</p> :
              <select className="select" aria-label="Official document" value={entry?.id || ''} onChange={e => pickDocument(e.target.value)}>
                <option value="">Select a document</option>
                {catalogue.map(item => <option value={item.id} key={item.id}>{item.publisher} · {item.party} · {item.label}</option>)}
              </select>}
            {entry && <a className="block underline break-all" href={entry.url} target="_blank" rel="noopener noreferrer">Check original PDF ↗ {entry.url.split('/').pop().split('?')[0]}</a>}
          </div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3" onChange={() => setConfirmed(false)}>
            <select value={form.partyId} onChange={e => setForm({ ...form, partyId: e.target.value })} className="select">
              <option value="">Select Party</option>
              {parties.map(p => <option key={p._id} value={p._id}>{p.name}</option>)}
            </select>
            <input placeholder="Election (e.g. Lok Sabha 2024)" value={form.election}
              onChange={e => setForm({ ...form, election: e.target.value })} className="input" />
            <input placeholder="Year (e.g. 2024)" value={form.year} type="number"
              onChange={e => setForm({ ...form, year: e.target.value })} className="input" />
            <select value={form.electionType} onChange={e => setForm({ ...form, electionType: e.target.value })} className="select">
              {['Lok Sabha', 'State Assembly', 'Local Body'].map(t => <option key={t}>{t}</option>)}
            </select>
          </div>
          {uploadMethod !== 'text' && <Language value={language} change={value => { setLanguage(value); setConfirmed(false); }}/>}
          {uploadMethod === 'text' ? (
            <textarea rows={6} placeholder="Paste manifesto text here..." value={form.text}
              onChange={e => setForm({ ...form, text: e.target.value })}
              className="input mb-3" />
          ) : uploadMethod === 'pdf' ? (
            <div className="border-2 border-dashed rounded-lg p-6 flex flex-col items-center justify-center mb-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-muted)' }}>
              <input type="file" accept="application/pdf" onChange={handleFileChange} className="hidden" id="pdf-upload" />
              <label htmlFor="pdf-upload" className="cursor-pointer btn-secondary text-sm mb-2">
                Choose PDF file
              </label>
              {selectedFile ? (
                <p className="text-sm" style={{ color: 'var(--text)' }}>Selected: <span className="font-semibold text-primary">{selectedFile.name}</span></p>
              ) : (
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>No file selected (PDF only)</p>
              )}
            </div>
          ) : <label className="block my-3">
            <input type="checkbox" checked={confirmed} disabled={!entry} onChange={e => setConfirmed(e.target.checked)} /> I checked the party, election, year and language against the original PDF.
          </label>}
          {uploadMethod !== 'text' && <p className="text-sm mb-3">The original PDF will be public. Scanned pages use local OCR. Extracted text goes to Groq for summaries and topics.</p>}
          <div className="flex gap-2">
            <button onClick={uploadMethod === 'text' ? handleUploadText : handleUploadPDF} disabled={uploading || (uploadMethod === 'sansad' && !confirmed)} className="btn-primary disabled:opacity-60">
              {uploading ? 'Submitting...' : uploadMethod === 'sansad' ? 'Import and index' : 'Submit & Process'}
            </button>
            <button onClick={() => setShowUpload(false)} className="btn-secondary">Cancel</button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Manifesto list */}
        <div className="lg:col-span-1">
          <h2 className="font-semibold mb-3" style={{ color: 'var(--text)' }}>Manifestos ({visible.length})</h2>
          {loading ? <LoadingSpinner /> :
            visible.length === 0 ? <EmptyState icon="📄" title="No manifestos yet" /> :
              <div className="space-y-2">
                {visible.map(m => (
                  <button key={m._id} onClick={() => { setSelected(m); setAnswer(null); setRetryLanguage(''); }}
                    className={`w-full text-left p-3 rounded-lg border transition-colors`}
                    style={{
                      borderColor: selected?._id === m._id ? 'var(--primary)' : 'var(--border)',
                      backgroundColor: selected?._id === m._id ? 'var(--primary-50)' : 'var(--bg-card)'
                    }}>
                    <div className="font-medium text-sm" style={{ color: 'var(--text)' }}>{getPartyName(m)} — {m.election}</div>
                    <div className="text-xs mt-0.5 flex flex-wrap items-center gap-2" style={{ color: 'var(--text-muted)' }}>
                      <span>{m.electionType} {m.ocrLanguage?.toUpperCase()}</span>
                      <span>{publisher(m.sourceUrl)}</span>
                      <span className="px-1.5 rounded" style={{
                        backgroundColor: m.status === 'indexed' ? 'rgba(16,185,129,0.1)' : m.status === 'processing' ? 'rgba(234,179,8,0.1)' : 'var(--bg-muted)',
                        color: m.status === 'indexed' ? '#10b981' : m.status === 'processing' ? '#eab308' : 'var(--text-soft)'
                      }}>
                        {m.status}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
          }
        </div>

        {/* RAG Q&A panel */}
        <div className="lg:col-span-2">
          {selected ? (
            <div className="card p-5">
              <div className="flex items-start justify-between gap-3 mb-2 flex-wrap">
                <div>
                  <h2 className="font-semibold" style={{ color: 'var(--text)' }}>
                    📄 {getPartyName(selected)} — {selected.election}
                  </h2>
                  <div className="flex items-center gap-2 flex-wrap mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                    <span>{selected.electionType}</span>
                    {selected.year && <span>· {selected.year}</span>}
                    {selected.pdfName && <span>· {selected.pdfName}</span>}
                  </div>
                </div>
                {isAdmin && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleReindex(selected._id)}
                      disabled={actionBusy || selected.needsSource || selected.status === 'processing'}
                      className="text-xs btn-secondary disabled:opacity-50"
                    >
                      Reindex
                    </button>
                    <button
                      onClick={() => handleDeleteManifesto(selected._id)}
                      disabled={actionBusy}
                      className="text-xs px-3 py-1.5 rounded-lg border text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50"
                      style={{ borderColor: 'rgba(239,68,68,0.3)' }}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
              {selected.pdfId && <div className="text-sm my-4 rounded-lg p-4 space-y-2 break-words" style={{ background: 'var(--bg-muted)' }}>
                {selected.sourceUrl && <>
                  <a className="underline font-semibold" href={selected.sourceUrl} target="_blank" rel="noopener noreferrer">{publisher(selected.sourceUrl)} · Original source ↗</a>
                  <p>{selected.sourceParty} · {selected.sourceLabel} · Retrieved {new Date(selected.fetchedAt).toLocaleDateString('en-IN')}</p>
                </>}
                <a className="block underline" href={(process.env.REACT_APP_API_URL || '/api') + '/manifestos/' + selected._id + '/pdf'} target="_blank" rel="noopener noreferrer">Open archived PDF ↗</a>
                {selected.pageCount > 0 && <p>{selected.pageCount} pages · {selected.ocrPages?.length || 0} read with OCR</p>}
                {!!selected.skippedPages?.length && <p>Excluded pages without reliable text · {selected.skippedPages.join(', ')}. Check the PDF before drawing conclusions.</p>}
                {selected.pdfHash && <details><summary className="cursor-pointer">File fingerprint (SHA-256)</summary><code className="break-all">{selected.pdfHash}</code></details>}
                {isAdmin && selected.status !== 'processing' && <Language value={retryLanguage || selected.ocrLanguage || 'eng'} change={setRetryLanguage}/>}
              </div>}
              {selected.processingNote && <p className="text-sm mb-2">{selected.processingNote}</p>}
              {selected.categories?.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {selected.categories.map(cat => (
                    <CategoryBadge key={cat} category={cat} />
                  ))}
                </div>
              )}
              {selected.summary && (
                <div className="mb-4 border-l-2 pl-3 prose prose-sm dark:prose-invert max-w-none prose-p:leading-relaxed" style={{ color: 'var(--text-soft)', borderColor: 'var(--primary)' }}>
                  <ReactMarkdown>{selected.summary}</ReactMarkdown>
                </div>
              )}

              {selected.status === 'indexed' ? (
                <>
                  <h3 className="font-medium text-sm mb-2" style={{ color: 'var(--text)' }}>🤖 Ask AI about this manifesto</h3>
                  <div className="flex gap-2 mb-4">
                    <input value={query} onChange={e => setQuery(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleAsk()}
                      placeholder="e.g. What promises were made about jobs?"
                      className="input flex-1" />
                    <button onClick={handleAsk} disabled={asking || !query.trim()} className="btn-primary disabled:opacity-60">
                      {asking ? <LoadingSpinner size="sm" /> : 'Ask'}
                    </button>
                  </div>

                  {/* Suggested */}
                  <div className="flex flex-wrap gap-1 mb-4">
                    {['What are the main economic promises?', 'What was promised for farmers?', 'Healthcare commitments?'].map(q => (
                      <button key={q} onClick={() => setQuery(q)}
                        className="text-xs px-2 py-1 border rounded-full transition-colors"
                        style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                        onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--primary)'; e.currentTarget.style.color = 'var(--primary)'; }}
                        onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--text-muted)'; }}>
                        {q}
                      </button>
                    ))}
                  </div>

                  {answer && (
                    <div className="rounded-lg p-5" style={{ backgroundColor: 'var(--primary-50)' }}>
                      <h4 className="font-medium text-sm mb-2" style={{ color: 'var(--text)' }}>Answer:</h4>
                      <div className="prose prose-sm dark:prose-invert max-w-none prose-p:leading-relaxed prose-li:marker:text-primary">
                        <ReactMarkdown>{answer.answer}</ReactMarkdown>
                      </div>
                      <CitationList sources={answer.sources} title="Relevant manifesto sections" />
                    </div>
                  )}
                </>
              ) : selected.status === 'failed' ? (
                <div className="rounded-lg p-4 text-sm border" style={{ backgroundColor: 'rgba(239,68,68,0.06)', color: '#ef4444', borderColor: 'rgba(239,68,68,0.25)' }}>
                  {selected.needsSource ? 'Upload a readable PDF or paste the original text as a new manifesto.' :
                    isAdmin ? 'Click Reindex above to retry processing.' : 'An admin needs to reindex this manifesto.'}
                </div>
              ) : (
                <div className="rounded-lg p-4 text-sm border flex items-center gap-2" style={{ backgroundColor: 'rgba(234,179,8,0.05)', color: '#ca8a04', borderColor: 'rgba(234,179,8,0.2)' }}>
                  <LoadingSpinner size="sm" />
                  <span>This manifesto is being processed (auto-refreshing every 5s). Status: <strong>{selected.status}</strong>.</span>
                </div>
              )}
            </div>
          ) : (
            <div className="card p-10 text-center" style={{ color: 'var(--text-muted)' }}>
              <div className="text-4xl mb-3">👈</div>
              <p className="text-sm">Select a manifesto to read its summary and ask AI questions</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
