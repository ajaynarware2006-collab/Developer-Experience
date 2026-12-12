import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, clearSession, getToken, setToken } from './api';
import type { User } from './types';

interface AuthValue {
  user: User | null; ready: boolean;
  login: (token: string) => Promise<User>; logout: () => void; setUser: (u: User) => void;
}
const Ctx = createContext<AuthValue>(null as unknown as AuthValue);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const onLogout = () => setUser(null);
    window.addEventListener('devxp:logout', onLogout);
    if (!getToken()) { setReady(true); return () => window.removeEventListener('devxp:logout', onLogout); }
    api<User>('/devxp/me').then(setUser).catch(() => clearSession()).finally(() => setReady(true));
    return () => window.removeEventListener('devxp:logout', onLogout);
  }, []);

  const login = useCallback(async (token: string) => {
    setToken(token);
    const me = await api<User>('/devxp/me');
    setUser(me);
    return me;
  }, []);

  const logout = useCallback(() => {
    api('/devxp/logout', { method: 'POST' }).catch(() => undefined);
    clearSession();
    setUser(null);
  }, []);

  return <Ctx.Provider value={{ user, ready, login, logout, setUser }}>{children}</Ctx.Provider>;
}
