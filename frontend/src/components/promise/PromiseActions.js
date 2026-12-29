import React from 'react';
import { Link } from 'react-router-dom';
import { useAccount } from '../../context/AccountContext';
import { useAuth } from '../../context/AuthContext';

export function AccountError() {
  const { error, refresh } = useAccount();
  return error && <p role="alert" className="my-3">{error} <button className="underline" onClick={refresh}>Refresh</button></p>;
}

export default function PromiseActions({ id, compact = false }) {
  const { user } = useAuth();
  const { data, busy, toggle } = useAccount();
  if (!user) return <Link className="inline-block mt-4 underline" to="/login" state={{ from: "/promises/" + id }}>Log in to bookmark or follow</Link>;
  return <>
    <div className="personal-actions">
      {['bookmarks', 'following'].map(kind => {
        const selected = !!data?.[kind].some(p => p._id === id);
        const bookmark = kind === 'bookmarks';
        return <button key={kind} aria-pressed={selected} disabled={!data || busy}
          onClick={() => toggle(kind, id, !selected)}>
          <svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="2" aria-hidden="true">
            <path d={bookmark ? 'M6 3H18V21L12 17L6 21Z' : 'M5 16L6 10A6 6 0 0 1 18 10L19 16L21 18H3ZM10 21H14'} />
          </svg>
          {bookmark ? (selected ? 'Bookmarked' : 'Bookmark') : (selected ? 'Following' : 'Follow')}
        </button>;
      })}
    </div>
    {!compact && <>
      <p className="text-xs mt-2" style={{ color: 'var(--text-muted)' }}>Follow for status changes and approved evidence in <Link className="underline" to="/account">My dashboard</Link>.</p>
      <AccountError />
    </>}
  </>;
}
