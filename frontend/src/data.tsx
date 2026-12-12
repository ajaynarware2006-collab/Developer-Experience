import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
import type { Overview } from './types';

interface DataValue { data: Overview | null; loading: boolean; error: string; reload: () => Promise<void> }
const Ctx = createContext<DataValue>(null as unknown as DataValue);
export const useData = () => useContext(Ctx);

export function DataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      setData(await api<Overview>('/devxp/overview'));
      setError('');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  // evaluate reminder rules once per session (server applies the "after reminder hour" rule) and surface browser alerts
  useEffect(() => {
    api<{ created: { title: string; message: string }[] }>('/devxp/notifications/check', { method: 'POST' })
      .then((r) => {
        if (r.created.length) {
          reload();
          if ('Notification' in window && Notification.permission === 'granted') r.created.forEach((n) => new Notification(n.title, { body: n.message }));
        }
      })
      .catch(() => undefined);
  }, [reload]);

  return <Ctx.Provider value={{ data, loading, error, reload }}>{children}</Ctx.Provider>;
}
