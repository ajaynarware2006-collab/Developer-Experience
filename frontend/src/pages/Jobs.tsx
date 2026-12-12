import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, RefreshCw, Search } from 'lucide-react';
import { ApiError, api } from '../api';
import { LinkedinIcon } from '../components/Brand';
import { Tilt } from '../components/Tilt';
import { Skeleton, Spinner } from '../components/ui';

interface Jobs {
  roles: { title: string; level: string; why: string; keywords: string; skills_to_highlight: string[]; links: { linkedin: string; google: string } }[];
  company_types?: { type: string; why: string; examples: string[]; links: { name: string; url: string }[] }[];
  weekly_tip?: string; template?: boolean; message?: string;
}

export default function Jobs() {
  const [d, setD] = useState<Jobs | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async (refresh = false) => {
    setBusy(true); setError('');
    try { setD(await api<Jobs>(`/devxp/jobs${refresh ? '?refresh=true' : ''}`)); } catch (e) { setError((e as ApiError).message); } finally { setBusy(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  return (
    <div className="col" style={{ gap: 20 }}>
      <div className="row between wrap"><div><h1 className="page-title">Jobs & internships</h1><p className="muted small">Role suggestions matched to your goal, refreshed weekly. Links open filtered searches for the past 7 days.</p></div>
        <button className="btn" onClick={() => load(true)} disabled={busy}>{busy ? <Spinner /> : <RefreshCw size={15} />} Refresh suggestions</button></div>
      {error && <div className="err">{error}</div>}
      {!d && !error && <div className="grid g2"><Skeleton h={200} /><Skeleton h={200} /></div>}
      {d?.message && <div className="glass empty">{d.message}</div>}
      {d?.weekly_tip && <div className="alert" style={{ borderColor: 'rgba(34,211,238,.4)', background: 'rgba(34,211,238,.08)' }}><span><b>This week:</b> {d.weekly_tip}</span></div>}
      <div className="grid g2">
        {d?.roles.map((r) => (
          <Tilt key={r.title} className="glass card" max={3}>
            <div className="row between"><h3>{r.title}</h3><span className="badge acc">{r.level}</span></div>
            <p className="muted small" style={{ margin: '6px 0 10px' }}>{r.why}</p>
            {!!r.skills_to_highlight?.length && <div className="row wrap" style={{ marginBottom: 14 }}>{r.skills_to_highlight.map((s) => <span key={s} className="chip tiny">{s}</span>)}</div>}
            <div className="row wrap"><a className="btn sm primary" href={r.links.linkedin} target="_blank" rel="noreferrer"><LinkedinIcon size={14} /> LinkedIn jobs</a><a className="btn sm" href={r.links.google} target="_blank" rel="noreferrer"><Search size={14} /> Google jobs</a></div>
          </Tilt>
        ))}
      </div>
      {!!d?.company_types?.length && <><h2 style={{ fontSize: 20 }}>Where to look</h2><div className="grid g2">
        {d.company_types.map((c) => <div key={c.type} className="glass card"><h3>{c.type}</h3><p className="muted small" style={{ margin: '4px 0 10px' }}>{c.why}</p><div className="row wrap">{c.links.map((l) => <a key={l.name} className="chip" href={l.url} target="_blank" rel="noreferrer">{l.name} <ExternalLink size={11} /></a>)}</div></div>)}
      </div></>}
      {d?.template && <p className="tiny faint">These are template suggestions. Add an ANTHROPIC_API_KEY to the backend for personalised AI picks.</p>}
    </div>
  );
}
