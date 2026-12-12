import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, ExternalLink, Flame, RefreshCw, Rocket, Sparkles } from 'lucide-react';
import { ApiError, api } from '../api';
import { useData } from '../data';
import { Tilt } from '../components/Tilt';
import { Check1, ProgressBar, Ring, Skeleton, Spinner, useToast } from '../components/ui';
import type { RoadmapFull } from '../types';

export default function Roadmap() {
  const { reload } = useData();
  const toast = useToast();
  const [plan, setPlan] = useState<RoadmapFull | null>(null);
  const [missing, setMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [week, setWeek] = useState<number | null>(null);
  const picked = useRef(false);

  const load = useCallback(async () => {
    try {
      const p = await api<RoadmapFull>('/devxp/roadmap');
      setPlan(p); setMissing(false);
      if (!picked.current && p.weeks.length) { setWeek(p.today.week); picked.current = true; }
    } catch (e) {
      if ((e as ApiError).status === 404) setMissing(true); else toast.show((e as ApiError).message);
    } finally { setLoading(false); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (plan?.status !== 'generating') return;
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [plan?.status, load]);
  useEffect(() => { if (plan?.status === 'ready') reload(); }, [plan?.status, reload]);

  async function generate() {
    if (plan?.status === 'ready' && !confirm('Create a fresh roadmap from your current profile? Your progress on the old one stays saved but the new plan starts from zero.')) return;
    setBusy(true);
    try { await api('/devxp/roadmap/generate', { method: 'POST' }); picked.current = false; await load(); }
    catch (e) { toast.show((e as ApiError).message); } finally { setBusy(false); }
  }
  async function toggle(key: string, done: boolean) {
    if (!plan) return;
    setPlan({ ...plan, completed_keys: done ? plan.completed_keys.filter((k) => k !== key) : [...plan.completed_keys, key] }); // optimistic
    try { await api('/devxp/roadmap/tasks', { method: 'PATCH', body: { task_key: key, completed: !done } }); await load(); reload(); }
    catch (e) { toast.show((e as ApiError).message); load(); }
  }
  async function reschedule() {
    try { await api('/devxp/roadmap/reschedule', { method: 'POST' }); picked.current = false; await load(); toast.show('Plan moved so today = your first unfinished day.'); }
    catch (e) { toast.show((e as ApiError).message); }
  }

  const done = useMemo(() => new Set(plan?.completed_keys ?? []), [plan]);
  if (loading) return <div className="grid g2"><Skeleton h={200} /><Skeleton h={200} /></div>;

  if (missing || !plan) return (
    <div className="glass empty"><Rocket size={36} style={{ margin: '0 auto 10px' }} /><h2>No roadmap yet</h2><p style={{ margin: '8px 0 18px' }}>Generate a plan from your onboarding answers.</p>
      <button className="btn primary" onClick={generate} disabled={busy}>{busy ? <Spinner /> : <><Sparkles size={16} /> Generate with AI</>}</button>{toast.node}</div>
  );

  if (plan.status === 'generating' && plan.weeks.length === 0) return (
    <div className="glass empty"><div className="spin" style={{ width: 34, height: 34, margin: '0 auto 14px' }} /><h2>Building your roadmap…</h2>
      <p style={{ margin: '8px 0 16px' }}>Designing {plan.total_weeks} weeks of day-by-day topics. This takes up to a minute.</p><div style={{ maxWidth: 320, margin: '0 auto' }}><ProgressBar value={plan.weeks_done} max={plan.total_weeks || 1} /></div></div>
  );

  if (plan.status === 'failed') return (
    <div className="glass empty"><h2>Generation failed</h2><p className="err" style={{ margin: '12px auto', maxWidth: 480 }}>{plan.error}</p><button className="btn primary" onClick={generate}>Try again</button>{toast.node}</div>
  );

  const current = plan.weeks.find((w) => w.week === (week ?? plan.today.week)) ?? plan.weeks[0];
  const weekProgress = (w: typeof current) => {
    const keys = w.days.flatMap((d) => d.topics.map((_, i) => `${w.week}-${d.day}-${i}`));
    return keys.length ? (keys.filter((k) => done.has(k)).length / keys.length) * 100 : 0;
  };
  return (
    <div className="col" style={{ gap: 20 }}>
      <div className="glass card row between wrap" style={{ gap: 20 }}>
        <div style={{ flex: 1, minWidth: 260 }}>
          <div className="row wrap" style={{ gap: 8, marginBottom: 6 }}>
            <span className="badge acc"><Sparkles size={12} /> {plan.source === 'ai' ? 'AI generated' : 'Template based'}</span>
            {plan.status === 'generating' && <span className="badge warn"><Spinner /> adding weeks {plan.weeks_done}/{plan.total_weeks}</span>}
          </div>
          <h1 className="page-title">{plan.title}</h1>
          <p className="muted small" style={{ marginTop: 6, maxWidth: 640 }}>{plan.summary}</p>
          {plan.error && plan.source === 'template' && <p className="tiny faint" style={{ marginTop: 6 }}>Note: {plan.error}</p>}
          <div className="row wrap" style={{ marginTop: 14 }}>
            <button className="btn sm" onClick={reschedule}><CalendarClock size={14} /> Move today to first unfinished day</button>
            <button className="btn sm" onClick={generate} disabled={busy}><RefreshCw size={14} /> Regenerate</button>
          </div>
        </div>
        <div className="row" style={{ gap: 22 }}>
          <div style={{ textAlign: 'center' }}><div className="row" style={{ justifyContent: 'center', gap: 6 }}><Flame color="var(--warn)" /><b style={{ fontSize: 26 }}>{plan.streak.current}</b></div><div className="tiny muted">day streak</div></div>
          <Ring percent={plan.stats.percent} size={104} sub={`${plan.stats.completed}/${plan.stats.total}`} />
        </div>
      </div>

      <div className="weeks">
        {plan.weeks.map((w) => (
          <button key={w.week} className={`wk ${current.week === w.week ? 'on' : ''}`} onClick={() => setWeek(w.week)}>
            <b>Week {w.week}{w.week === plan.today.week ? ' •' : ''}</b><span className="tiny faint" style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 100 }}>{w.title}</span><div className="bar"><i style={{ width: `${weekProgress(w)}%` }} /></div>
          </button>
        ))}
      </div>

      <div className="glass card">
        <div className="row between wrap"><div><div className="tiny muted" style={{ fontWeight: 700, letterSpacing: '.08em' }}>WEEK {current.week}</div><h2 style={{ fontSize: 22, margin: '2px 0 4px' }}>{current.title}</h2><p className="muted small">{current.goal}</p></div>
          {current.fallback && <span className="badge warn">template week</span>}</div>
        {(current.outcomes.length > 0 || current.project) && <div className="grid g2" style={{ marginTop: 14 }}>
          {current.outcomes.length > 0 && <div><div className="small muted" style={{ fontWeight: 700, marginBottom: 6 }}>By the end of the week</div><ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{current.outcomes.map((o) => <li key={o}>{o}</li>)}</ul></div>}
          {current.project && <div className="glass" style={{ padding: 14 }}><div className="tiny muted" style={{ fontWeight: 700 }}>PROJECT</div><b>{current.project.title}</b><p className="small muted">{current.project.description}</p></div>}
        </div>}
      </div>

      <div className="grid g2">
        {current.days.map((d) => {
          const isToday = current.week === plan.today.week && d.day === plan.today.day;
          return (
            <Tilt key={d.day} className={`glass day ${isToday ? 'today' : ''}`} max={3}>
              <div className="row between" style={{ marginBottom: 10 }}><div><b>Day {d.day}</b> {isToday && <span className="badge acc">Today</span>}<div className="small muted">{d.focus}</div></div><span className="tiny faint">{d.topics.reduce((a, t) => a + t.minutes, 0)} min</span></div>
              <div className="col" style={{ gap: 8 }}>
                {d.topics.map((t, i) => {
                  const key = `${current.week}-${d.day}-${i}`, isDone = done.has(key);
                  return (
                    <div key={key} className={`task ${isDone ? 'done' : ''}`}>
                      <Check1 on={isDone} onClick={() => toggle(key, isDone)} />
                      <div style={{ flex: 1 }}><div className="tt" style={{ fontSize: 14, fontWeight: 600 }}>{t.title}</div><div className="row tiny" style={{ marginTop: 5 }}><span className={`type ${t.type}`}>{t.type}</span><span className="faint">{t.minutes} min</span></div></div>
                      <a className="iconbtn" style={{ width: 30, height: 30 }} target="_blank" rel="noreferrer" href={`https://www.youtube.com/results?search_query=${encodeURIComponent(t.search_query)}`} aria-label="Find a resource"><ExternalLink size={13} /></a>
                    </div>
                  );
                })}
              </div>
            </Tilt>
          );
        })}
      </div>
      <p className="tiny faint">Want a different plan? <Link to="/app/profile" className="grad-text">Edit your profile</Link>, then regenerate.</p>
      {toast.node}
    </div>
  );
}
