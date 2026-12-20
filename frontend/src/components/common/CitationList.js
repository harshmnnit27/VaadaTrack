import React, { useState } from 'react';
import { CategoryBadge } from './index';

export default function CitationList({ sources = [], title = 'Sources' }) {
  const [expanded, setExpanded] = useState(false);

  if (!sources || sources.length === 0) return null;

  const visibleSources = expanded ? sources : sources.slice(0, 2);

  return (
    <div className="mt-3 pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
          {title} ({sources.length})
        </span>
        {sources.length > 2 && (
          <button
            type="button"
            onClick={() => setExpanded(prev => !prev)}
            className="text-xs hover:underline"
            style={{ color: 'var(--primary)' }}
          >
            {expanded ? 'Show less' : `Show all ${sources.length}`}
          </button>
        )}
      </div>

      <div className="space-y-2">
        {visibleSources.map((s, i) => {
          const pct = typeof s.score === 'number' ? Math.round(s.score * 100) : null;
          return (
            <details
              key={`${s.chunkIndex ?? i}-${i}`}
              className="rounded-lg border px-3 py-2 text-xs"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-muted)' }}
            >
              <summary className="cursor-pointer flex items-center justify-between gap-2 list-none">
                <div className="flex items-center gap-2 min-w-0">
                  <CategoryBadge category={s.category || 'Other'} />
                  {typeof s.chunkIndex === 'number' && (
                    <span style={{ color: 'var(--text-faint)' }}>Chunk #{s.chunkIndex + 1}</span>
                  )}
                </div>
                {pct !== null && (
                  <span
                    className="px-1.5 py-0.5 rounded font-medium flex-shrink-0"
                    style={{
                      backgroundColor: pct >= 55 ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.12)',
                      color: pct >= 55 ? '#10b981' : '#f59e0b',
                    }}
                  >
                    {pct}% match
                  </span>
                )}
              </summary>
              <p className="mt-2 leading-relaxed italic" style={{ color: 'var(--text-soft)' }}>
                &ldquo;{s.text}{(s.text || '').length >= 450 ? '...' : ''}&rdquo;
              </p>
            </details>
          );
        })}
      </div>
    </div>
  );
}
