import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import type { Overview } from './types';

/** Dashboard data, cached by TanStack Query. `reload` refetches; `data` stays available while refetching. */
export function useData() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['overview'], queryFn: () => api<Overview>('/devxp/overview') });
  return {
    data: q.data ?? null,
    loading: q.isLoading,
    error: q.error ? (q.error as Error).message : '',
    reload: async () => { await qc.invalidateQueries({ queryKey: ['overview'] }); },
  };
}

/** Runs the reminder rules once per session and shows browser alerts for anything new. */
export function useReminderCheck() {
  const qc = useQueryClient();
  useEffect(() => {
    api<{ created: { title: string; message: string }[] }>('/devxp/notifications/check', { method: 'POST' })
      .then((r) => {
        if (!r.created.length) return;
        qc.invalidateQueries({ queryKey: ['overview'] });
        if ('Notification' in window && Notification.permission === 'granted') r.created.forEach((n) => new Notification(n.title, { body: n.message }));
      })
      .catch(() => undefined);
  }, [qc]);
}
