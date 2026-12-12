import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Briefcase, CheckCheck, Code2, Flame, Target } from 'lucide-react';
import { ApiError, api, timeAgo } from '../api';
import { useData } from '../data';
import { GithubIcon, LeetcodeIcon, LinkedinIcon } from '../components/Brand';
import { Skeleton, Spinner, useToast } from '../components/ui';
import type { Notice } from '../types';

const ICONS: Record<string, React.ReactNode> = { github: <GithubIcon size={18} />, leetcode: <LeetcodeIcon size={18} />, linkedin: <LinkedinIcon size={18} />, roadmap: <Target size={18} />, jobs: <Briefcase size={18} /> };

export default function Notifications() {
  const { reload } = useData();
  const nav = useNavigate();
  const toast = useToast();
  const [items, setItems] = useState<Notice[] | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { try { setItems((await api<{ items: Notice[] }>('/devxp/notifications')).items); } catch (e) { toast.show((e as ApiError).message); } }, [toast]);
  useEffect(() => { load(); }, [load]);
  async function open(n: Notice) {
    if (!n.read) { await api(`/devxp/notifications/${n.id}/read`, { method: 'POST' }).catch(() => undefined); reload(); }
    if (n.link) nav(n.link); else load();
  }
  async function readAll() { await api('/devxp/notifications/read-all', { method: 'POST' }); await load(); reload(); }
  async function check() {
    setBusy(true);
    try {
      const r = await api<{ created: Notice[] }>('/devxp/notifications/check?force=true', { method: 'POST' });
      toast.show(r.created.length ? `${r.created.length} new reminder(s)` : 'Nothing new — you are on track (or already notified today).');
      await load(); reload();
    } catch (e) { toast.show((e as ApiError).message); } finally { setBusy(false); }
  }
  return (
    <div className="col" style={{ gap: 20, maxWidth: 820 }}>
      <div className="row between wrap"><div><h1 className="page-title">Notifications</h1><p className="muted small">Reminders for commits, LeetCode, LinkedIn and your roadmap.</p></div>
        <div className="row"><button className="btn sm" onClick={check} disabled={busy}>{busy ? <Spinner /> : <Flame size={14} />} Check now</button><button className="btn sm" onClick={readAll}><CheckCheck size={14} /> Mark all read</button></div></div>
      {!items && <Skeleton h={160} />}
      {items && !items.length && <div className="glass empty"><Bell size={34} style={{ margin: '0 auto 10px' }} /><p>No notifications yet. Reminders appear after your reminder time if you skip a commit, a LeetCode problem or your roadmap tasks.</p></div>}
      <div className="col" style={{ gap: 10 }}>
        {items?.map((n) => (
          <button key={n.id} className="task" style={{ textAlign: 'left', width: '100%', opacity: n.read ? 0.65 : 1, borderColor: n.read ? undefined : 'var(--a1)' }} onClick={() => open(n)}>
            <div className="iconbtn" style={{ flex: 'none' }}>{ICONS[n.kind] || <Code2 size={18} />}</div>
            <div style={{ flex: 1 }}><div className="row between"><b className="small">{n.title}</b><span className="tiny faint">{timeAgo(n.created_at)}</span></div><div className="small muted" style={{ marginTop: 3 }}>{n.message}</div></div>
            {!n.read && <span className="dot" style={{ marginTop: 6 }} />}
          </button>
        ))}
      </div>
      {toast.node}
    </div>
  );
}
