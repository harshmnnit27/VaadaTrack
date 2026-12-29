import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

function AuthCard({ title, subtitle, children }) {
  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12"
      style={{ backgroundColor: 'var(--bg)' }}>
      <div className="w-full max-w-[380px]">
        {/* Logo */}
        <div className="flex justify-center mb-8">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ backgroundColor: 'var(--primary)' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white"
                strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 12l2 2 4-4"/>
                <path d="M21 12c0 4.97-4.03 9-9 9S3 16.97 3 12 7.03 3 12 3s9 4.03 9 9z"/>
              </svg>
            </div>
            <span className="font-bold text-base" style={{ color: 'var(--text)' }}>VaadaTrack</span>
          </Link>
        </div>

        <div className="card p-8">
          <h1 className="text-xl font-bold mb-1" style={{ color: 'var(--text)' }}>{title}</h1>
          <p className="text-sm mb-6" style={{ color: 'var(--text-muted)' }}>{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  );
}

function FieldGroup({ label, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-medium" style={{ color: 'var(--text-soft)' }}>{label}</label>
      {children}
    </div>
  );
}

export function LoginPage() {
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { from, passwordUpdated } = useLocation().state || {};
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      await login(form.email, form.password);
      navigate(/^\/(account|promises)([/?]|$)/.test(from) ? from : '/', { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed');
    } finally { setLoading(false); }
  };

  return (
    <AuthCard title="Welcome back" subtitle="Sign in to your VaadaTrack account">
      {passwordUpdated && <p role="status" className="mb-4">Password updated. Sign in with your new password.</p>}
      {error && (
        <div className="text-xs rounded-lg px-3.5 py-2.5 mb-5"
          style={{ backgroundColor: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', color: '#ef4444' }}>
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <FieldGroup label="Email address">
          <input type="email" placeholder="you@example.com" value={form.email}
            onChange={e => setForm({ ...form, email: e.target.value })}
            className="input" required />
        </FieldGroup>
        <FieldGroup label="Password">
          <input type="password" placeholder="••••••••" value={form.password}
            onChange={e => setForm({ ...form, password: e.target.value })}
            className="input" required />
        </FieldGroup>
        <Link to="/forgot-password" state={{ email: form.email }} className="block text-right text-sm font-medium" style={{ color: 'var(--green)' }}>Forgot password?</Link>
        <button type="submit" disabled={loading} className="btn-primary w-full py-2.5 mt-1">
          {loading ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="text-center text-xs mt-5" style={{ color: 'var(--text-muted)' }}>
        Don't have an account?{' '}
        <Link to="/register" className="font-medium" style={{ color: 'var(--primary)' }}>Create one</Link>
      </p>
    </AuthCard>
  );
}

export function RegisterPage() {
  return <EmailForm reset={false}/>;
}

export function ForgotPasswordPage() {
  return <EmailForm reset/>;
}

function EmailForm({ reset }) {
  const location = useLocation();
  const [email, setEmail] = useState(reset ? location.state?.email || '' : '');
  const [sent, setSent] = useState(false);
  const [wait, setWait] = useState(0);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const { register, requestCode, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function send() {
    if (busy || wait) return;
    setBusy('send');
    setError('');
    try {
      if (reset) await api.post('/auth/forgot-password', { email: email.trim() });
      else await requestCode(email.trim());
      setCode('');
      setSent(true);
      setWait(60);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not send the verification code.');
    } finally { setBusy(''); }
  }

  async function submit(event) {
    event.preventDefault();
    if (!sent) return send();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    if (reset && fields.get('password') !== fields.get('confirm')) {
      setError('Passwords do not match.');
      return;
    }
    setBusy('verify');
    setError('');
    try {
      if (reset) {
        await api.post('/auth/reset-password', { email: email.trim(), code, password: fields.get('password') });
        logout();
        navigate('/login', { replace: true, state: { passwordUpdated: true } });
        return;
      }
      await register(fields.get('name'), email.trim(), fields.get('password'), code);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Verification failed. Please try again.');
    } finally { setBusy(''); }
  }

  return <AuthCard title={reset ? 'Reset your password' : sent ? 'Verify your email' : 'Create an account'}
    subtitle={reset ? (sent ? 'If this email is registered, a six-digit code will arrive shortly. It expires in 10 minutes.'
      : 'Enter your account email to request a password reset code.') : sent ? 'Enter the latest six-digit code sent to ' + email + '. It expires in 10 minutes.'
      : 'We’ll send you a one-time code to confirm your email address.'}>
    {error && <p className="mb-4 text-sm" role="alert" style={{ color: 'var(--clay)' }}>{error}</p>}
    <form onSubmit={submit} className="space-y-4">
      {!sent ? <FieldGroup label="Email address">
        <input type="email" aria-label="Email address" autoComplete="email" placeholder="you@example.com"
          value={email} onChange={e => setEmail(e.target.value)} disabled={!!busy} className="input" required/>
      </FieldGroup> : <>
        <FieldGroup label="Email verification code">
          <input aria-label="Email verification code" inputMode="numeric" autoComplete="one-time-code"
            pattern="[0-9]{6}" maxLength={6} value={code} placeholder="000000" autoFocus
            onChange={e => setCode(e.target.value.replace(/\D/g, ''))} className="input tracking-widest" required/>
        </FieldGroup>
        <div className="flex flex-wrap justify-between gap-2 text-xs font-medium">
          <button type="button" disabled={!!busy || !!wait} className="disabled:opacity-60" onClick={send}>
            {busy === 'send' ? 'Sending…' : wait ? 'Resend in ' + wait + 's' : 'Resend code'}
          </button>
          <button type="button" disabled={!!busy} onClick={() => {
            setSent(false); setWait(0); setCode(''); setError('');
          }}>Change email</button>
        </div>
        {!reset && <FieldGroup label="Full name">
          <input name="name" aria-label="Full name" autoComplete="name" maxLength={100} className="input" required/>
        </FieldGroup>}
        <FieldGroup label={reset ? 'New password' : 'Password'}>
          <input name="password" aria-label={reset ? 'New password' : 'Password'} type="password" autoComplete="new-password"
            minLength={12} placeholder="At least 12 characters" className="input" required/>
        </FieldGroup>
        {reset && <FieldGroup label="Confirm new password">
          <input name="confirm" aria-label="Confirm new password" type="password"
            autoComplete="new-password" minLength={12} className="input" required/>
        </FieldGroup>}
      </>}
      <button type="submit" disabled={!!busy} className="btn-primary w-full py-2.5">
        {sent ? (busy === 'verify' ? 'Verifying…' : reset ? 'Reset password' : 'Verify and create account')
          : (busy ? 'Sending…' : reset ? 'Send reset code' : 'Send verification code')}
      </button>
    </form>
    <p className="text-center text-xs mt-5">{reset ? 'Remember your password?' : 'Already have an account?'}{' '}
      <Link to="/login" className="font-medium" style={{ color: 'var(--primary)' }}>Sign in</Link>
    </p>
  </AuthCard>;
}

export default LoginPage;
