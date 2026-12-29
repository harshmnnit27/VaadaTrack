import { useReading } from '../context/reading';
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { promiseAPI, partyAPI } from '../services/api';
import PromiseCard from '../components/promise/PromiseCard';
import { LoadingSpinner, EmptyState } from '../components/common';

const CATEGORIES = [
  'Agriculture', 'Economy', 'Defence', 'Education', 'Health',
  'Infrastructure', 'Employment', 'Environment', 'Social Welfare',
  'Taxation', 'Foreign Policy', 'Governance', 'Technology', 'Other',
];
const STATUSES = ['Fulfilled', 'Partially Fulfilled', 'Broken', 'Pending', 'In Progress', 'Unverifiable'];
const YEARS = ['2024', '2023', '2022', '2021', '2020', '2019', '2014'];
const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest First' },
  { value: 'oldest', label: 'Oldest First' },
  { value: 'most_voted', label: 'Most Voted' },
  { value: 'highest_score', label: 'Highest AI Score' },
];

const escapeCsv = (val) => {
  const str = String(val ?? '').replace(/\r?\n/g, ' ');
  return /[",]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
};

export default function PromisesPage() {
  const { t, lite } = useReading();
  const [searchParams, setSearchParams] = useSearchParams();
  const [promises, setPromises] = useState([]);
  const [parties, setParties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [exporting, setExporting] = useState(false);

  const [page, setPage] = useState(() => Math.max(1, parseInt(searchParams.get('page'), 10) || 1));
  const [searchInput, setSearchInput] = useState(() => searchParams.get('search') || '');
  const [filters, setFilters] = useState(() => ({
    party: searchParams.get('party') || '',
    category: searchParams.get('category') || '',
    status: searchParams.get('status') || '',
    year: searchParams.get('year') || '',
    sort: searchParams.get('sort') || 'newest',
    search: searchParams.get('search') || '',
  }));

  const [previousLite, setPreviousLite] = useState(lite);
  if (previousLite !== lite) {
    setPreviousLite(lite);
    setPage(1);
  }

  // Debounce search input without resetting page on initial mount
  useEffect(() => {
    if (searchInput === filters.search) return;
    const t = setTimeout(() => {
      setFilters(f => ({ ...f, search: searchInput }));
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput, filters.search]);

  // Keep URL query params in sync
  useEffect(() => {
    const next = {};
    if (filters.party) next.party = filters.party;
    if (filters.category) next.category = filters.category;
    if (filters.status) next.status = filters.status;
    if (filters.year) next.year = filters.year;
    if (filters.search) next.search = filters.search;
    if (filters.sort && filters.sort !== 'newest') next.sort = filters.sort;
    if (page > 1) next.page = String(page);
    setSearchParams(next, { replace: true });
  }, [filters, page, setSearchParams]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = {
      page,
      limit: lite ? 6 : 18,
      ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)),
    };
    promiseAPI.getAll(params).then(({data}) => {
      if (!active) return;
      setPromises(data.promises || []);
      setTotal(data.total || 0);
    }).catch(console.error).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [page, filters, lite]);

  useEffect(() => { partyAPI.getAll().then(r => setParties(r.data)).catch(() => {}); }, []);

  const setFilter = (key, value) => { setFilters(f => ({ ...f, [key]: value })); setPage(1); };
  const resetFilters = () => {
    setSearchInput('');
    setFilters({ party: '', category: '', status: '', year: '', sort: 'newest', search: '' });
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    filters.party || filters.category || filters.status || filters.year || filters.search || filters.sort !== 'newest'
  );

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const params = {
        page: 1,
        limit: 100,
        ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)),
      };
      const { data } = await promiseAPI.getAll(params);
      const rows = data.promises || [];
      const headers = ['Title', 'Party', 'Election', 'Year', 'Category', 'Status', 'AI Score', 'Upvotes', 'Downvotes', 'Description'];
      const csvLines = [
        headers.join(','),
        ...rows.map(p => [
          p.title,
          p.party?.abbreviation || p.party?.name || '',
          p.election,
          p.year,
          p.category,
          p.status,
          p.verificationScore ?? 0,
          p.upvotes ?? 0,
          p.downvotes ?? 0,
          p.description,
        ].map(escapeCsv).join(',')),
      ];
      const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'vaadatrack-promises.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      alert('Export failed: ' + (e.response?.data?.message || e.message));
    } finally {
      setExporting(false);
    }
  };

  const totalPages = Math.ceil(total / (lite ? 6 : 18));

  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-6 py-9" style={{ minHeight: '80vh' }}>
      <div className="flex items-start justify-between gap-4 flex-wrap mb-7">
        <div className="page-header mb-0">
          <h1>{t('Election Promises')}</h1>
          <p>{total > 0 ? `${total} promises tracked` : loading ? 'Loading…' : 'No matching promises'}</p>
        </div>
        <div className="flex items-center gap-2">
          {hasActiveFilters && (
            <button onClick={resetFilters} className="btn-secondary text-xs py-1.5 px-3">
              Reset Filters
            </button>
          )}
          <button
            onClick={handleExportCsv}
            disabled={exporting || total === 0}
            className="btn-secondary text-xs py-1.5 px-3 disabled:opacity-50"
          >
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-4 mb-7">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative lg:col-span-2">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4"
              style={{ color: 'var(--text-faint)' }}
              fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
            </svg>
            <input type="text" placeholder={t('Search promises') + '…'} value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
              className="input pl-9" />
          </div>
          <select value={filters.party} onChange={e => setFilter('party', e.target.value)} className="select">
            <option value="">{t('All Parties')}</option>
            {parties.map(p => <option key={p._id} value={p._id}>{p.abbreviation} — {p.name}</option>)}
          </select>
          <select value={filters.category} onChange={e => setFilter('category', e.target.value)} className="select">
            <option value="">{t('All Categories')}</option>
            {CATEGORIES.map(c => <option key={c} value={c}>{t(c)}</option>)}
          </select>
          <select value={filters.status} onChange={e => setFilter('status', e.target.value)} className="select">
            <option value="">{t('All Statuses')}</option>
            {STATUSES.map(s => <option key={s} value={s}>{t(s)}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select value={filters.year} onChange={e => setFilter('year', e.target.value)} className="select">
              <option value="">Year</option>
              {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
            <select value={filters.sort} onChange={e => setFilter('sort', e.target.value)} className="select">
              {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><LoadingSpinner size="lg" /></div>
      ) : promises.length === 0 ? (
        <EmptyState icon="search" title="No promises found" description="Try adjusting your filters or search term." />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {promises.map((p, i) => (
              <div key={p._id} className="card-enter" style={{ animationDelay: `${i * 25}ms` }}>
                <PromiseCard promise={p} />
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex justify-center items-center gap-1.5 mt-10">
              <button onClick={() => setPage(p => p - 1)} disabled={page === 1}
                className="btn-secondary py-1.5 px-3 text-xs disabled:opacity-40">
                ← Prev
              </button>
              {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => i + 1).map(p => (
                <button key={p} onClick={() => setPage(p)}
                  className="w-8 h-8 rounded-lg text-xs font-medium transition-colors"
                  style={{
                    backgroundColor: page === p ? 'var(--text)' : 'transparent',
                    color: page === p ? 'var(--bg)' : 'var(--text-muted)',
                  }}>
                  {p}
                </button>
              ))}
              {totalPages > 7 && <span className="text-xs px-1" style={{ color: 'var(--text-faint)' }}>…</span>}
              <button onClick={() => setPage(p => p + 1)} disabled={page >= totalPages}
                className="btn-secondary py-1.5 px-3 text-xs disabled:opacity-40">
                Next →
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
