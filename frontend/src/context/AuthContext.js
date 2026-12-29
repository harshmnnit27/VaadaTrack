import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api, { setUnauthorizedHandler } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    setUser(null);
    localStorage.removeItem('vaadatrack_user');
    delete api.defaults.headers.common['Authorization'];
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  useEffect(() => {
    let active = true;
    const stored = localStorage.getItem('vaadatrack_user');
    if (!stored) {
      setLoading(false);
      return;
    }

    let parsed;
    try {
      parsed = JSON.parse(stored);
    } catch {
      logout();
      setLoading(false);
      return;
    }

    if (!parsed?.token) {
      logout();
      setLoading(false);
      return;
    }

    api.defaults.headers.common['Authorization'] = `Bearer ${parsed.token}`;
    api.get('/auth/me')
      .then(({ data }) => {
        if (!active) return;
        const fresh = { ...data, token: parsed.token };
        setUser(fresh);
        localStorage.setItem('vaadatrack_user', JSON.stringify(fresh));
      })
      .catch(() => {
        if (active) logout();
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [logout]);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    setUser(data);
    localStorage.setItem('vaadatrack_user', JSON.stringify(data));
    api.defaults.headers.common['Authorization'] = `Bearer ${data.token}`;
    return data;
  };

  const requestCode = email => api.post('/auth/register/request-code', { email });

  const register = async (name, email, password, code) => {
    const { data } = await api.post('/auth/register', { name, email, password, code });
    setUser(data);
    localStorage.setItem('vaadatrack_user', JSON.stringify(data));
    api.defaults.headers.common['Authorization'] = `Bearer ${data.token}`;
    return data;
  };

  const updateName = async name => {
    const { data } = await api.patch('/account/profile', { name });
    const updated = { ...user, name: data.name };
    if (api.defaults.headers.common.Authorization !== 'Bearer ' + user.token) return;
    localStorage.setItem('vaadatrack_user', JSON.stringify(updated));
    setUser(updated);
  };

  return (
    <AuthContext.Provider value={{ user, login, requestCode, register, logout, updateName, loading, isAdmin: user?.role === 'admin' }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
