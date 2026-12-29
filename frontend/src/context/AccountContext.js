import { useReading } from '../context/reading';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { accountAPI } from '../services/api';

const AccountContext = createContext({ unread: 0 });
export const useAccount = () => useContext(AccountContext);

export function AccountProvider({ children }) {
  const { user } = useAuth();
  return <Account key={user?._id || 'guest'} active={!!user}>{children}</Account>;
}

function Account({ active, children }) {
  const { lite } = useReading();
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const version = useRef(0);

  const refresh = useCallback(async () => {
    const sequence = ++version.current;
    try {
      const result = await accountAPI.get();
      if (sequence === version.current) {
        setData(result.data);
        setError('');
      }
    } catch {
      if (sequence === version.current) setError('Could not refresh your dashboard.');
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    refresh();
    const visible = () => { if (!document.hidden) refresh(); };
    const timer = lite ? null : setInterval(visible, 60000);
    window.addEventListener('focus', visible);
    return () => {
      version.current++;
      clearInterval(timer);
      window.removeEventListener('focus', visible);
    };
  }, [active, refresh, lite]);

  async function update(action) {
    setBusy(true);
    setError('');
    try {
      await action();
      await refresh();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save your change.');
    } finally {
      setBusy(false);
    }
  }
  const unread = data?.notifications.filter(n => n.unread).length || 0;
  const toggle = (kind, id, enabled) => update(() => accountAPI.set(kind, id, enabled));
  const markRead = () => update(() => accountAPI.read(data.notifications[0].at));

  return <AccountContext.Provider value={{ data, busy, error, refresh, toggle, markRead, unread }}>
    {children}
  </AccountContext.Provider>;
}
