import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAccount } from '../context/AccountContext';
import { StatusBadge } from '../components/common';
import PromiseActions, { AccountError } from '../components/promise/PromiseActions';

const tabs = { notifications: 'Notifications', bookmarks: 'Bookmarks', following: 'Following', profile: 'Profile' };

function Profile() {
  const { user, updateName } = useAuth();
  const [name, setName] = useState(user.name);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  async function save(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await updateName(name.trim());
      setName(name.trim());
      setFeedback('Display name saved.');
    } catch {
      setFeedback('Unable to save your name. Please try again.');
    } finally {
      setSaving(false);
    }
  }
  return <form className="max-w-md space-y-4" onSubmit={save}>
    <label className="block">Display name
      <input className="input mt-2" value={name} maxLength={80} required disabled={saving}
        onChange={e => { setName(e.target.value); setFeedback(''); }} />
    </label>
    <p>Email · {user.email}</p>
    <p>Account type · {user.role}</p>
    <button className="vt-action disabled:opacity-50" disabled={saving || !name.trim() || name.trim() === user.name}>
      {saving ? 'Saving…' : 'Save changes'}
    </button>
    <p role="status">{feedback}</p>
  </form>;
}

export default function AccountPage() {
  const { user } = useAuth();
  const { data, unread, busy, markRead } = useAccount();
  const [params] = useSearchParams();
  const tab = Object.keys(tabs).find(key => key === params.get('tab')) || 'notifications';
  const items = data?.[tab] || [];
  const inbox = tab === 'notifications';
  return <div className="vt-wrap personal">
    <p className="vt-kicker">My dashboard</p>
    <h1>{user.name}</h1>
    <nav aria-label="My dashboard">
      {Object.entries(tabs).map(([key, label]) => <Link key={key} to={'/account?tab=' + key}
        aria-current={tab === key ? 'page' : undefined}>
        {label} {data && key !== 'profile' && <b>{key === 'notifications' ? unread : data[key].length}</b>}
      </Link>)}
    </nav>
    <section className="card p-5 sm:p-7">
      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <h2 className="text-xl">{tabs[tab]}</h2>
        {inbox && unread > 0 && <button className="underline" disabled={busy} onClick={markRead}>Mark all as read</button>}
      </div>
      <AccountError/>
      {tab === 'profile' ? <Profile /> : !data ? <p>Waiting for dashboard data…</p> : <>
        {inbox && <p className="text-sm mb-4" style={{ color: 'var(--text-muted)' }}>
          Updates from promises you follow appear here. Unfollowing removes their updates.
        </p>}
        {!items.length && <div className="text-center py-10">
          <p className="mb-5">{inbox ? 'No new status changes or approved evidence yet.' :
            tab === 'following' ? 'Follow a promise to receive updates.' : 'Bookmark a promise to find it here.'}</p>
          <Link to="/promises" className="vt-action">Explore promises</Link>
        </div>}
        {items.map(item => inbox ?
          <Link className="personal-row" key={item.id} to={'/promises/' + item.promiseId}>
            <span>{item.unread && <b className="personal-new">New</b>}{item.message}
              <strong>{item.title}</strong></span>
            <time dateTime={item.at}>{new Date(item.at).toLocaleString('en-IN')}</time>
          </Link> :
          <article className="personal-row" key={item._id}>
            <Link to={'/promises/' + item._id}>
              {item.party?.abbreviation} · {item.election}
              <strong>{item.title}</strong><StatusBadge status={item.status}/>
            </Link>
            <PromiseActions id={item._id} compact/>
          </article>)}
      </>}
    </section>
  </div>;
}
