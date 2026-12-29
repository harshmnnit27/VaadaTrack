import { useReading } from '../../context/reading';
import ReadingControls from './ReadingControls';
import React, { useState, useEffect } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useAccount } from '../../context/AccountContext';
import { useTheme } from '../../context/ThemeContext';

function SunIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="5"/>
      <line x1="12" y1="1" x2="12" y2="3"/>
      <line x1="12" y1="21" x2="12" y2="23"/>
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/>
      <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
      <line x1="1" y1="12" x2="3" y2="12"/>
      <line x1="21" y1="12" x2="23" y2="12"/>
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/>
      <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/>
    </svg>
  );
}

export function Brand() {
  return <Link to="/" className="vt-brand" aria-label="VaadaTrack home">
    <svg width="34" height="36" viewBox="0 0 34 36" fill="none" aria-hidden="true">
      <path d="M3 7L16 3L29 7V19Q28 27 16 33Q3 27 3 19Z" fill="currentColor"/>
      <path d="M9 16L15 22L31 6" stroke="var(--bg-card)" strokeWidth="7"/>
      <path d="M9 16L15 22L31 6" stroke="#ffa53f" strokeWidth="4"/>
    </svg>
    <span>Vaada<b>Track</b></span>
  </Link>;
}

const links = [['/', 'Home'], ['/promises', 'Promises'], ['/parties', 'Parties'],
  ['/manifestos', 'Manifestos'], ['/insights', 'Insights'], ['/compare', 'Compare'], ['/chat', 'Ask AI']];

export default function Navbar() {
  const { t } = useReading();
  const { user, logout, isAdmin } = useAuth();
  const { unread } = useAccount();
  const { dark, toggle } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [location]);

  return (
    <header className="vt-header" onKeyDown={e => { if (e.key === 'Escape') setOpen(false); }}>
      <div className="vt-wrap vt-bar">
        <Brand />
        <nav aria-label="Main" id="navigation" className={open ? 'vt-open' : ''}>
          {links.map(([path, label]) => <NavLink key={path} to={path}>{t(label)}</NavLink>)}
          {user && <NavLink to="/account">{t('My dashboard')} {unread > 0 &&
            <b className="personal-badge" aria-label={unread + ' unread notifications'}>{unread}</b>}</NavLink>}
          {isAdmin && <NavLink to="/admin">Admin</NavLink>}
          {user ? <button className="vt-action" onClick={() => { logout(); navigate('/'); }}>{t('Sign out')}</button> :
            <><Link className="vt-login" to="/login">{t('Log in')}</Link><Link className="vt-action" to="/register">{t('Sign up')}</Link></>}
        </nav>
        <ReadingControls closeMenu={() => setOpen(false)}/>
        <button className="vt-icon" onClick={toggle} aria-label={dark ? 'Use light mode' : 'Use dark mode'}>
          {dark ? <SunIcon /> : <MoonIcon />}
        </button>
        <button className="vt-menu" aria-label="Toggle navigation" aria-expanded={open}
          aria-controls="navigation" onClick={() => setOpen(!open)}>{open ? '×' : '☰'}</button>
      </div>
    </header>
  );
}
