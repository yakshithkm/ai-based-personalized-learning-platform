import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import api from '../api/client';
import { clearQueryCache } from '../api/cacheStore';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const bootstrap = async () => {
      const token = localStorage.getItem('token');
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const { data } = await api.get('/auth/profile');
        setUser(data.user);
      } catch (error) {
        localStorage.removeItem('token');
      } finally {
        setLoading(false);
      }
    };

    bootstrap();
  }, []);

  const login = async (payload) => {
    const { data } = await api.post('/auth/login', payload);
    clearQueryCache();
    localStorage.setItem('token', data.token);
    setUser(data.user);
  };

  // Dedicated admin login - hits the separate /api/admin/login endpoint (backend
  // rejects non-admin credentials there), but stores the resulting token/user the
  // same way as student login so the rest of the app (ProtectedRoute, api client's
  // Authorization header) needs no special-casing for admin sessions.
  const loginAdmin = async (payload) => {
    const { data } = await api.post('/admin/login', payload);
    clearQueryCache();
    localStorage.setItem('token', data.token);
    setUser(data.user);
  };

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    clearQueryCache();
    localStorage.setItem('token', data.token);
    setUser(data.user);
  };

  const logout = () => {
    localStorage.removeItem('token');
    clearQueryCache();
    setUser(null);
  };

  // Optimistic: name/exam show up app-wide at once and are restored if the request fails.
  // Language is applied only after the server accepts it.
  const updateProfile = async (changes) => {
    const previous = user;
    const { preferredLanguage, ...visible } = changes;
    setUser((current) => current && { ...current, ...visible });
    try {
      const { data } = await api.patch('/auth/profile', changes);
      setUser((current) => current && { ...current, ...data.user });
      return data.user;
    } catch (error) {
      setUser((current) => current && { ...current, name: previous?.name, targetExam: previous?.targetExam });
      throw error;
    }
  };

  const value = useMemo(
    () => ({ user, loading, login, loginAdmin, register, logout, updateProfile }),
    [user, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);