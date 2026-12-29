import AnswerMarkdown from '../components/common/AnswerMarkdown';
import { useReading } from '../context/reading';
import { Deadline, Research } from '../components/promise/Verification';
import SimpleExplanation from '../components/promise/SimpleExplanation';
import { verificationDate, publisher } from '../components/common/provenance';
import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { promiseAPI, aiAPI } from '../services/api';
import { StatusBadge, CategoryBadge, LoadingSpinner } from '../components/common';
import PromiseActions from '../components/promise/PromiseActions';
import { useAuth } from '../context/AuthContext';

const EVIDENCE_TYPE_LABELS = {
  news: 'News Article',
  government_order: 'Govt Order',
  report: 'Official Report',
  budget: 'Budget', parliament: 'Parliamentary record', announcement: 'Government announcement', scheme: 'Scheme update',
  other: 'Other',
};

const SOURCE_LABELS = {
  admin: 'Admin',
  ai: 'AI Analysis',
  community: 'Community Vote',
};

const EMPTY_EVIDENCE = {
  title: '',
  url: '',
  source: '',
  date: '',
  type: 'news',
  description: '',
};

function EvidenceChecks({ result, evidence }) {
  if (!result.checks?.length) return null;
  return <div className="text-sm my-4 space-y-3">
    <h4>Source assessment</h4>
    <p className="text-xs">Based on submitted summaries. Linked articles were not independently checked.</p>
    {result.checks.map(check => {
      const item = evidence.find(e => e._id === check.evidenceId);
      if (!item) return null;
      return <div key={check.evidenceId} className="border-l-2 pl-3">
        <strong className="capitalize">{check.verdict}</strong> · {item.url ?
          <a href={item.url} target="_blank" rel="noopener noreferrer" className="underline">{item.title} ↗</a> : item.title}
        <p>{check.reason}</p>
      </div>;
    })}
    {result.gaps && <div><h4>Evidence gaps</h4><p>{result.gaps}</p></div>}
  </div>;
}

export default function PromiseDetailPage() {
  const { id } = useParams();
  const { user, loading } = useAuth();
  if (loading) return <LoadingSpinner />;
  return <PromiseDetails key={id + (user?._id || 'guest')} id={id} />;
}

function PromiseDetails({ id }) {
  const { lang } = useReading();
  const { user, isAdmin } = useAuth();
  const [promise, setPromise] = useState(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [voted, setVoted] = useState(false);

  // Evidence form state
  const [showEvidenceForm, setShowEvidenceForm] = useState(false);
  const [evidenceForm, setEvidenceForm] = useState(EMPTY_EVIDENCE);
  const [submittingEvidence, setSubmittingEvidence] = useState(false);
  const [evidenceFeedback, setEvidenceFeedback] = useState(null);

  const loadPromise = () => {
    setLoading(true);
    promiseAPI.getById(id)
      .then(r => setPromise(r.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadPromise();
  }, [id]);

  const handleAnalyze = async () => {
    setAnalyzing(true);
    try {
      const { data } = await aiAPI.analyzePromise(id);
      setPromise(prev => ({ ...prev, recommendation: data }));
    } catch (e) { alert('Analysis failed: ' + (e.response?.data?.message || e.message)); }
    finally { setAnalyzing(false); }
  };

  const review = async (decision) => {
    setAnalyzing(true);
    try {
      await aiAPI.reviewRecommendation(id, promise.recommendation._id, decision);
      loadPromise();
    } catch (e) {
      alert(e.response?.data?.message || 'Review failed');
      if (e.response?.status === 409) loadPromise();
    } finally {
      setAnalyzing(false);
    }
  };

  const handleVote = async (type) => {
    if (!user) return alert('Login to vote');
    if (voted) return alert('Already voted');
    try {
      const { data } = await promiseAPI.vote(id, type);
      setPromise(prev => ({
        ...prev,
        upvotes: data.upvotes,
        downvotes: data.downvotes,
      }));
      setVoted(true);
    } catch (e) { alert(e.response?.data?.message || 'Vote failed'); }
  };

  const handleAddEvidence = async (e) => {
    e.preventDefault();
    if (!evidenceForm.title.trim()) return;
    setSubmittingEvidence(true);
    setEvidenceFeedback(null);
    try {
      const { data } = await promiseAPI.addEvidence(id, evidenceForm);
      setEvidenceFeedback({ type: 'success', text: data.message });
      setEvidenceForm(EMPTY_EVIDENCE);
      setShowEvidenceForm(false);
      loadPromise();
    } catch (err) {
      setEvidenceFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to submit evidence',
      });
    } finally {
      setSubmittingEvidence(false);
    }
  };

  const handleReviewEvidence = async (evidenceId, moderationStatus) => {
    try {
      await promiseAPI.reviewEvidence(id, evidenceId, moderationStatus);
      loadPromise();
    } catch (err) {
      alert(err.response?.data?.message || 'Review failed');
    }
  };

  const handleDeleteEvidence = async (evidenceId) => {
    if (!window.confirm('Delete this evidence item?')) return;
    try {
      await promiseAPI.deleteEvidence(id, evidenceId);
      loadPromise();
    } catch (err) {
      alert(err.response?.data?.message || 'Delete failed');
    }
  };

  if (loading) return <div className="flex justify-center py-20"><LoadingSpinner size="lg" /></div>;
  if (!promise) return <div className="text-center py-20" style={{ color: 'var(--text-muted)' }}>Promise not found</div>;

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <Link to="/promises" className="text-sm hover:underline mb-4 block" style={{ color: 'var(--primary)' }}>← Back to Promises</Link>

      <div className="card p-6 mb-4">
        <div className="flex items-start justify-between gap-3 mb-3">
          <h1 className="text-xl font-bold flex-1" style={{ color: 'var(--text)' }}>{promise.title}</h1>
          <StatusBadge status={promise.status} />
        </div>

        <div className="flex flex-wrap gap-2 mb-4">
          <CategoryBadge category={promise.category} />
          <span className="text-xs">{verificationDate(promise.verifiedAt)}</span>
          {promise.party && (
            <span className="px-2 py-0.5 rounded text-xs font-medium text-white"
              style={{ backgroundColor: promise.party.color || 'var(--primary)' }}>
              {promise.party.name}
            </span>
          )}
          <span className="px-2 py-0.5 rounded text-xs" style={{ backgroundColor: 'var(--bg-muted)', color: 'var(--text-soft)' }}>
            {promise.election}
          </span>
        </div>

        <p className="leading-relaxed" style={{ color: 'var(--text-soft)' }}>{promise.description}</p>
        {promise.sourcePage && promise.manifesto && <a className="underline text-sm" target="_blank" rel="noreferrer"
          href={`${process.env.REACT_APP_API_URL || '/api'}/manifestos/${promise.manifesto}/pdf#page=${promise.sourcePage}`}>Manifesto · page {promise.sourcePage} ↗</a>}
        <SimpleExplanation key={promise._id + lang} promise={promise}/>
        <Deadline deadline={promise.deadline}/>
        <PromiseActions id={id} />

        {promise.verificationScore > 0 && (
          <div className="mt-3 text-sm" style={{ color: 'var(--text-muted)' }}>
            AI Confidence: <span className="font-medium" style={{ color: 'var(--primary)' }}>{promise.verificationScore}%</span>
          </div>
        )}
      </div>

      {/* AI Analysis */}
      <div className="card p-5 mb-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold" style={{ color: 'var(--text)' }}>🤖 AI Analysis</h2>
          {isAdmin && !promise.recommendation && (
            <button onClick={handleAnalyze} disabled={analyzing}
              className="text-xs btn-primary flex items-center gap-1 disabled:opacity-60">
              {analyzing ? <><LoadingSpinner size="sm" /> Analyzing...</> : 'Generate recommendation'}
            </button>
          )}
        </div>
        {isAdmin && promise.recommendation && (
          <section className="rounded-lg border p-4 mb-4 space-y-3 text-sm">
            <h3 className="font-semibold">Private draft · {promise.recommendation.status} · AI confidence {promise.recommendation.score}%</h3>
            <AnswerMarkdown>{promise.recommendation.analysis}</AnswerMarkdown>
            <EvidenceChecks result={promise.recommendation} evidence={promise.evidence} />
            <p>Check the approved evidence below before publishing this status and explanation.</p>
            <div className="flex flex-wrap gap-2">
              <button className="btn-primary" disabled={analyzing} onClick={() => review('approve')}>Approve and publish</button>
              <button className="px-3 py-2 border rounded-lg" disabled={analyzing} onClick={() => review('reject')}>Reject draft</button>
            </div>
          </section>
        )}
        <EvidenceChecks result={promise} evidence={promise.evidence} />
        {promise.aiAnalysis ? (
          <AnswerMarkdown>{promise.aiAnalysis}</AnswerMarkdown>
        ) : (
          <p className="text-sm italic" style={{ color: 'var(--text-muted)' }}>
            No published analysis yet.
          </p>
        )}
      </div>

      {isAdmin && <Research promise={promise} reload={loadPromise} review={item => {
        setEvidenceFeedback(null);
        setEvidenceForm({ ...EMPTY_EVIDENCE, title:item.title, url:item.url, source:item.source, date:item.date || '', type:item.type });
        setShowEvidenceForm(true);
        requestAnimationFrame(() => document.getElementById('review-summary')?.focus());
      }}/>}
      {/* Evidence & Submission */}
      <div className="card p-5 mb-4">
        <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
          <h2 className="font-semibold" style={{ color: 'var(--text)' }}>
            📰 Evidence ({promise.evidence?.length || 0})
          </h2>
          {user ? (
            <button
              onClick={() => { setShowEvidenceForm(prev => !prev); setEvidenceFeedback(null); }}
              className="text-xs btn-secondary"
            >
              {showEvidenceForm ? 'Cancel' : '+ Submit Evidence'}
            </button>
          ) : (
            <Link to="/login" className="text-xs hover:underline" style={{ color: 'var(--primary)' }}>
              Login to submit evidence
            </Link>
          )}
        </div>

        {evidenceFeedback && (
          <div
            className="text-xs rounded-lg p-3 mb-3 border"
            style={{
              backgroundColor: evidenceFeedback.type === 'success' ? 'rgba(16,185,129,0.08)' : 'rgba(239,68,68,0.08)',
              borderColor: evidenceFeedback.type === 'success' ? 'rgba(16,185,129,0.25)' : 'rgba(239,68,68,0.25)',
              color: evidenceFeedback.type === 'success' ? '#10b981' : '#ef4444',
            }}
          >
            {evidenceFeedback.text}
          </div>
        )}

        {showEvidenceForm && user && (
          <form onSubmit={handleAddEvidence} className="rounded-lg p-4 mb-4 space-y-3 border"
            style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)' }}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                placeholder="Evidence title*"
                value={evidenceForm.title}
                onChange={e => setEvidenceForm({ ...evidenceForm, title: e.target.value })}
                className="input"
              />
              <select
                value={evidenceForm.type}
                onChange={e => setEvidenceForm({ ...evidenceForm, type: e.target.value })}
                className="select"
              >
                {Object.entries(EVIDENCE_TYPE_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>{label}</option>
                ))}
              </select>
              <input
                placeholder="Source name (e.g. PIB, The Hindu)"
                value={evidenceForm.source}
                onChange={e => setEvidenceForm({ ...evidenceForm, source: e.target.value })}
                className="input"
              />
              <input
                type="date"
                value={evidenceForm.date}
                onChange={e => setEvidenceForm({ ...evidenceForm, date: e.target.value })}
                className="input"
              />
            </div>
            <input
              type="url"
              placeholder="Source URL (https://...)"
              value={evidenceForm.url}
              onChange={e => setEvidenceForm({ ...evidenceForm, url: e.target.value })}
              className="input"
            />
            <textarea
              rows={2}
              id="review-summary" required={isAdmin}
              placeholder="Brief summary of how this supports or contradicts the promise"
              value={evidenceForm.description}
              onChange={e => setEvidenceForm({ ...evidenceForm, description: e.target.value })}
              className="input"
            />
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {isAdmin ? 'Admin submissions are approved immediately.' : 'Submissions appear publicly after admin review.'}
              </span>
              <button type="submit" disabled={submittingEvidence} className="btn-primary text-xs">
                {submittingEvidence ? 'Submitting...' : isAdmin ? 'Approve and attach evidence' : 'Submit Evidence'}
              </button>
            </div>
          </form>
        )}

        {promise.evidence?.length > 0 ? (
          <div className="space-y-3">
            {promise.evidence.map((e, i) => {
              const modStatus = e.moderationStatus || 'approved';
              return (
                <div key={e._id || i} className="border-l-2 pl-3 py-1" style={{
                  borderColor: modStatus === 'pending' ? '#f59e0b' : modStatus === 'rejected' ? '#ef4444' : 'var(--primary)',
                }}>
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="font-medium text-sm" style={{ color: 'var(--text)' }}>{e.title}</div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--bg-muted)', color: 'var(--text-soft)' }}>
                        {EVIDENCE_TYPE_LABELS[e.type] || 'Other'} · {publisher(e.url)}{e.contribution && ' · ' + e.contribution + ' submission'}
                      </span>
                      {modStatus !== 'approved' && (
                        <span
                          className="text-[11px] px-1.5 py-0.5 rounded capitalize font-medium"
                          style={{
                            backgroundColor: modStatus === 'pending' ? 'rgba(245,158,11,0.12)' : 'rgba(239,68,68,0.12)',
                            color: modStatus === 'pending' ? '#f59e0b' : '#ef4444',
                          }}
                        >
                          {modStatus === 'pending' ? 'Pending Review' : 'Rejected'}
                        </span>
                      )}
                    </div>
                  </div>
                  {e.description && <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>{e.description}</p>}
                  <div className="flex items-center justify-between gap-2 mt-1.5 flex-wrap">
                    <div className="flex items-center gap-3 text-xs" style={{ color: 'var(--text-faint)' }}>
                      {e.url ? (
                        <a href={e.url} target="_blank" rel="noopener noreferrer" className="hover:underline" style={{ color: 'var(--primary)' }}>
                          {e.source || 'View Source'} →
                        </a>
                      ) : e.source ? (
                        <span>{e.source}</span>
                      ) : null}
                      {e.date && <span>{new Date(e.date).toLocaleDateString()}</span>}
                    </div>
                    {isAdmin && e._id && (
                      <div className="flex items-center gap-2">
                        {modStatus !== 'approved' && (
                          <button onClick={() => handleReviewEvidence(e._id, 'approved')} className="text-xs hover:underline" style={{ color: '#10b981' }}>
                            Approve
                          </button>
                        )}
                        {modStatus !== 'rejected' && (
                          <button onClick={() => handleReviewEvidence(e._id, 'rejected')} className="text-xs hover:underline" style={{ color: '#f59e0b' }}>
                            Reject
                          </button>
                        )}
                        <button onClick={() => handleDeleteEvidence(e._id)} className="text-xs text-red-500 hover:underline">
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-sm italic" style={{ color: 'var(--text-muted)' }}>
            No evidence attached yet. {user ? 'Be the first to submit a credible source!' : 'Login to contribute evidence.'}
          </p>
        )}
      </div>

      {/* Status Audit Timeline */}
      {promise.statusHistory?.length > 0 && (
        <div className="card p-5 mb-4">
          <h2 className="font-semibold mb-3" style={{ color: 'var(--text)' }}>🕒 Status History</h2>
          <div className="space-y-3">
            {promise.statusHistory.map((h, i) => (
              <div key={h._id || i} className="flex items-start gap-3 text-xs">
                <div className="w-2 h-2 rounded-full mt-1.5 flex-shrink-0" style={{ backgroundColor: 'var(--primary)' }} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium" style={{ color: 'var(--text)' }}>
                      {h.from ? `${h.from} → ${h.to}` : h.to}
                    </span>
                    <span className="px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--bg-muted)', color: 'var(--text-soft)' }}>
                      {SOURCE_LABELS[h.source] || h.source}
                    </span>
                    {h.at && <span style={{ color: 'var(--text-faint)' }}>{new Date(h.at).toLocaleString()}</span>}
                  </div>
                  {h.assessment && <details className="my-2">
                    <summary className="cursor-pointer">View assessment and sources</summary>
                    <p className="mt-2">{h.assessment}</p>
                    {h.evidenceIds?.map(ref => {
                      const item = promise.evidence.find(e => e._id === ref && e.moderationStatus !== 'rejected');
                      return <p key={ref} className="mt-1">{item?.url ?
                        <a className="underline" href={item.url} target="_blank" rel="noreferrer">{item.title} ↗</a> :
                        item?.title || 'Source withdrawn'}</p>;
                    })}
                  </details>}
                  {h.reason && <p className="mt-0.5" style={{ color: 'var(--text-muted)' }}>{h.reason}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Voting */}
      <div className="card p-5">
        <h2 className="font-semibold mb-3" style={{ color: 'var(--text)' }}>Community opinion</h2>
        <p className="text-sm mb-3">Votes show public opinion only. They do not change the published status.</p>
        <div className="flex items-center gap-4">
          <button onClick={() => handleVote('up')} disabled={voted}
            className="flex items-center gap-2 px-4 py-2 rounded-lg border hover:bg-[rgba(16,185,129,0.05)] disabled:opacity-50 text-sm"
            style={{ borderColor: 'rgba(16,185,129,0.3)', color: '#10b981' }}>
            👍 Fulfilled &nbsp;{promise.upvotes || 0}
          </button>
          <button onClick={() => handleVote('down')} disabled={voted}
            className="flex items-center gap-2 px-4 py-2 rounded-lg border hover:bg-[rgba(239,68,68,0.05)] disabled:opacity-50 text-sm"
            style={{ borderColor: 'rgba(239,68,68,0.3)', color: '#ef4444' }}>
            👎 Not Fulfilled &nbsp;{promise.downvotes || 0}
          </button>
        </div>
        {!user && <p className="text-xs mt-2" style={{ color: 'var(--text-faint)' }}>Login to vote</p>}
      </div>
    </div>
  );
}
