import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bell, CheckCircle2, ExternalLink, Flame, RefreshCw, Star, Trash2, Upload } from 'lucide-react';
import { ApiError, api, timeAgo } from '../api';
import { useData } from '../data';
import { GithubIcon, LeetcodeIcon, LinkedinIcon } from '../components/Brand';
import { Tilt } from '../components/Tilt';
import { Heatmap, ProgressBar, Ring, Skeleton, Spinner, StatusBadge, useToast } from '../components/ui';
import type { GitHubData, LeetCodeData, LinkedInData } from '../types';

type Tab = 'github' | 'leetcode' | 'linkedin' | 'reminders';
const LANG_COLORS = ['#ff8a4c', '#b8d6ee', '#f26a21', '#94bce0', '#ffb070', '#7fe2b8'];

export default function Integrations() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'github';
  const { reload } = useData();
  const toast = useToast();
  const set = (t: Tab) => setParams({ tab: t });
  useEffect(() => {
    if (params.get('connected')) toast.show('GitHub connected 🎉');
    if (params.get('error')) toast.show(params.get('error')!);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const tabs: [Tab, string, React.ReactNode][] = [['github', 'GitHub', <GithubIcon size={16} />], ['leetcode', 'LeetCode', <LeetcodeIcon size={16} />], ['linkedin', 'LinkedIn', <LinkedinIcon size={16} />], ['reminders', 'Reminders', <Bell size={16} />]];
  return (
    <div className="col" style={{ gap: 20 }}>
      <div><h1 className="page-title">Integrations</h1><p className="muted small">Connect your accounts so DEV/XP can track progress and remind you.</p></div>
      <div className="tabs">{tabs.map(([k, label, icon]) => <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => set(k)}>{icon}{label}</button>)}</div>
      {tab === 'github' && <GitHubTab toast={toast.show} onChange={reload} />}
      {tab === 'leetcode' && <LeetCodeTab toast={toast.show} onChange={reload} />}
      {tab === 'linkedin' && <LinkedInTab toast={toast.show} onChange={reload} />}
      {tab === 'reminders' && <RemindersTab toast={toast.show} />}
      {toast.node}
    </div>
  );
}
type TabProps = { toast: (m: string) => void; onChange: () => void };

/* ------------------------------------------------------------------ GitHub */
function GitHubTab({ toast, onChange }: TabProps) {
  const [d, setD] = useState<GitHubData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async (refresh = false) => {
    setBusy(true);
    try { setD(await api<GitHubData>(`/devxp/github/stats${refresh ? '?refresh=true' : ''}`)); } catch (e) { toast((e as ApiError).message); setD({ connected: true, error: (e as ApiError).message }); }
    finally { setLoading(false); setBusy(false); }
  }, [toast]);
  useEffect(() => { load(); }, [load]);
  async function connect() {
    try { const r = await api<{ url: string }>('/devxp/github/connect-url', { method: 'POST' }); window.location.href = r.url; } catch (e) { toast((e as ApiError).message); }
  }
  async function disconnect() {
    if (!confirm('Disconnect GitHub?')) return;
    await api('/devxp/github', { method: 'DELETE' }); await load(); onChange();
  }
  if (loading) return <Skeleton h={260} />;
  if (!d?.connected) return (
    <div className="glass card empty"><GithubIcon size={40} style={{ margin: '0 auto 12px' }} /><h2>Connect GitHub</h2>
      <p style={{ maxWidth: 480, margin: '8px auto 18px' }}>See your repos, last commit, streak and languages, and get a reminder on days you haven't committed. Only public data and your contribution calendar are read.</p>
      <button className="btn primary" onClick={connect}><GithubIcon size={16} /> Connect with GitHub</button></div>
  );
  if (d.error && !d.username) return <div className="err">{d.error} <button className="btn sm" onClick={() => load(true)}>Retry</button></div>;
  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="glass card row between wrap">
        <div className="row">{d.avatar_url && <img className="avatar" style={{ width: 56, height: 56, borderRadius: 18 }} src={d.avatar_url} alt="" />}
          <div><h2>{d.name || d.username}</h2><a className="muted small" href={d.profile_url} target="_blank" rel="noreferrer">@{d.username} <ExternalLink size={11} /></a>{d.bio && <p className="tiny faint">{d.bio}</p>}</div></div>
        <div className="row"><button className="btn sm" onClick={() => load(true)} disabled={busy}>{busy ? <Spinner /> : <RefreshCw size={14} />} Refresh</button><button className="btn sm danger" onClick={disconnect}><Trash2 size={14} /> Disconnect</button></div>
      </div>
      {d.stale && <div className="alert"><span>Showing saved data — GitHub could not be reached: {d.error}</span></div>}
      <div className={`alert ${d.committed_today ? '' : 'bad'}`} style={d.committed_today ? { borderColor: 'rgba(52,211,153,.4)', background: 'rgba(52,211,153,.08)' } : {}}>
        {d.committed_today ? <CheckCircle2 color="var(--ok)" /> : <Flame color="var(--bad)" />}
        <b>{d.committed_today ? `You committed today (${d.today_count} contribution${d.today_count === 1 ? '' : 's'}). Streak: ${d.current_streak} days.` : `No commit yet today. ${d.current_streak ? `Your ${d.current_streak}-day streak is at risk.` : 'Push something small to start a streak.'}`}</b>
      </div>
      <div className="grid g4">
        {[['Repositories', d.repository_count], ['Commits (1 yr)', d.total_commits], ['Stars earned', d.total_stars], ['Followers', d.followers], ['Current streak', `${d.current_streak} d`], ['Longest streak', `${d.longest_streak} d`], ['Active days (30d)', d.active_days_30d], ['Contributions (30d)', d.contributions_30d]].map(([k, v]) => (
          <Tilt key={String(k)} className="glass stat" max={4}><div className="k">{k}</div><div className="v">{v ?? '—'}</div></Tilt>
        ))}
      </div>
      <div className="grid g2">
        <div className="glass card"><h3>Last commit</h3>
          {d.last_commit ? <div style={{ marginTop: 10 }}><div className="mono small">{d.last_commit.message || '(no message)'}</div><div className="small muted" style={{ marginTop: 6 }}>{d.last_commit.repo} · {timeAgo(d.last_commit.at)}</div>{d.last_commit.url && <a className="tiny grad-text" href={d.last_commit.url} target="_blank" rel="noreferrer">View commit</a>}</div>
            : <p className="muted small" style={{ marginTop: 8 }}>{d.last_commit_at ? timeAgo(d.last_commit_at) : 'No public commits found.'}</p>}
          {d.last_active_date && <p className="tiny faint" style={{ marginTop: 10 }}>Last contribution day: {d.last_active_date}</p>}
        </div>
        <div className="glass card"><h3>Languages</h3>
          {d.languages?.length ? <><div className="lang" style={{ margin: '14px 0 10px' }}>{d.languages.map((l, i) => <i key={l.name} style={{ width: `${l.percent}%`, background: LANG_COLORS[i % 6] }} />)}</div>
            <div className="row wrap">{d.languages.map((l, i) => <span key={l.name} className="chip"><span style={{ width: 8, height: 8, borderRadius: 9, background: LANG_COLORS[i % 6] }} />{l.name} {l.percent}%</span>)}</div></> : <p className="muted small" style={{ marginTop: 8 }}>No language data.</p>}
        </div>
      </div>
      <div className="glass card"><h3 style={{ marginBottom: 12 }}>Contribution calendar</h3>{d.calendar && <Heatmap days={d.calendar} />}</div>
      {!!d.top_repos?.length && <div className="glass card"><h3 style={{ marginBottom: 12 }}>Top repositories</h3><div className="grid g2">
        {d.top_repos.map((r) => <a key={r.name} href={r.url} target="_blank" rel="noreferrer" className="task" style={{ display: 'block' }}><div className="row between"><b>{r.name}</b><span className="row tiny faint"><Star size={12} />{r.stars}</span></div><p className="tiny muted" style={{ margin: '4px 0 6px' }}>{r.description || 'No description'}</p><div className="tiny faint">{r.language || '—'} · pushed {timeAgo(r.pushed_at)}</div></a>)}
      </div></div>}
      {d.warnings?.map((w) => <p key={w} className="tiny faint">⚠ {w}</p>)}
      <p className="tiny faint">Private repositories are not counted (DEV/XP asks GitHub for the minimum permissions).</p>
    </div>
  );
}

/* ------------------------------------------------------------------ LeetCode */
interface Suggestions { plan: string; picks: { title: string; difficulty: string; topic: string; why: string; url: string }[]; template?: boolean }
function LeetCodeTab({ toast, onChange }: TabProps) {
  const [d, setD] = useState<LeetCodeData | null>(null);
  const [sug, setSug] = useState<Suggestions | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const load = useCallback(async (refresh = false) => {
    setBusy(true);
    try {
      const r = await api<LeetCodeData>(`/devxp/leetcode${refresh ? '?refresh=true' : ''}`);
      setD(r);
      if (r.connected && !r.error) api<Suggestions>('/devxp/leetcode/suggestions').then(setSug).catch(() => undefined);
    } catch (e) { setD({ connected: true, error: (e as ApiError).message }); } finally { setLoading(false); setBusy(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  async function save() {
    setBusy(true);
    try { setD(await api<LeetCodeData>('/devxp/leetcode/username', { method: 'PUT', body: { username: name } })); onChange(); toast('LeetCode connected'); load(); }
    catch (e) { toast((e as ApiError).message); } finally { setBusy(false); }
  }
  async function remove() { if (!confirm('Disconnect LeetCode?')) return; await api('/devxp/leetcode', { method: 'DELETE' }); setD({ connected: false }); setSug(null); onChange(); }
  if (loading) return <Skeleton h={260} />;
  if (!d?.connected) return (
    <div className="glass card" style={{ maxWidth: 520 }}><div className="row"><LeetcodeIcon size={28} /><h2>Connect LeetCode</h2></div>
      <p className="muted small" style={{ margin: '8px 0 16px' }}>Enter your public LeetCode username. No password needed — DEV/XP reads your public profile (make sure it is not private).</p>
      <div className="row"><input className="input" placeholder="your-leetcode-username" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && name && save()} /><button className="btn primary" disabled={busy || !name.trim()} onClick={save}>{busy ? <Spinner /> : 'Connect'}</button></div></div>
  );
  if (d.error && !d.username) return <div className="err">{d.error} <button className="btn sm" onClick={() => load(true)}>Retry</button> <button className="btn sm danger" onClick={remove}>Disconnect</button></div>;
  const s = d.solved!, t = d.totals!;
  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="glass card row between wrap">
        <div className="row">{d.avatar_url && <img className="avatar" style={{ width: 56, height: 56, borderRadius: 18 }} src={d.avatar_url} alt="" />}<div><h2>{d.real_name || d.username}</h2><a className="muted small" href={d.profile_url} target="_blank" rel="noreferrer">@{d.username} <ExternalLink size={11} /></a>{!!d.ranking && <p className="tiny faint">Global rank #{d.ranking.toLocaleString()}</p>}</div></div>
        <div className="row"><button className="btn sm" onClick={() => load(true)} disabled={busy}>{busy ? <Spinner /> : <RefreshCw size={14} />} Refresh</button><button className="btn sm danger" onClick={remove}><Trash2 size={14} /> Disconnect</button></div>
      </div>
      <div className={`alert ${d.solved_today ? '' : 'bad'}`} style={d.solved_today ? { borderColor: 'rgba(52,211,153,.4)', background: 'rgba(52,211,153,.08)' } : {}}>
        {d.solved_today ? <CheckCircle2 color="var(--ok)" /> : <Flame color="var(--bad)" />}
        <b>{d.solved_today ? `Solved today: ${d.solved_today_titles?.join(', ')}` : 'Nothing solved today yet. One problem keeps the streak alive.'}</b>
      </div>
      <div className="grid g2" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.2fr)' }}>
        <div className="glass card row" style={{ gap: 22 }}>
          <Ring percent={t.all ? (s.all / t.all) * 100 : 0} size={116} label={s.all} sub="solved" />
          <div className="col" style={{ flex: 1, gap: 10 }}>{(['easy', 'medium', 'hard'] as const).map((k) => <div key={k}><div className="row between tiny"><span className="muted" style={{ textTransform: 'capitalize' }}>{k}</span><b>{s[k]} / {t[k]}</b></div><ProgressBar value={s[k]} max={t[k] || 1} /></div>)}</div>
        </div>
        <div className="grid g3" style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))' }}>
          <div className="glass stat"><div className="k">Streak</div><div className="v">{d.streak}<span className="small muted"> d</span></div></div>
          <div className="glass stat"><div className="k">Active days</div><div className="v">{d.active_days}</div></div>
          <div className="glass stat"><div className="k">Last 30 d</div><div className="v">{d.submissions_30d}</div></div>
          <div className="glass stat" style={{ gridColumn: 'span 3' }}><div className="k">Last solved</div><div className="small" style={{ marginTop: 4 }}>{d.last_solved_at ? timeAgo(d.last_solved_at) : 'No recent accepted submissions'}</div></div>
        </div>
      </div>
      {d.daily_challenge && <Tilt className="glass card" max={3}><div className="row between wrap"><div><div className="tiny muted" style={{ fontWeight: 700, letterSpacing: '.08em' }}>DAILY CHALLENGE</div><h3 style={{ margin: '4px 0' }}>#{d.daily_challenge.number} {d.daily_challenge.title}</h3><div className="row wrap" style={{ gap: 6 }}><span className={`badge ${d.daily_challenge.difficulty === 'Easy' ? 'ok' : d.daily_challenge.difficulty === 'Medium' ? 'warn' : 'bad'}`}>{d.daily_challenge.difficulty}</span>{d.daily_challenge.topics.slice(0, 4).map((x) => <span key={x} className="chip tiny">{x}</span>)}</div></div>
        <div className="row"><StatusBadge ok={!!d.daily_challenge_done} yes="Done today" no="Not done" /><a className="btn primary sm" href={d.daily_challenge.url} target="_blank" rel="noreferrer">Solve <ExternalLink size={13} /></a></div></div></Tilt>}
      <div className="grid g2">
        <div className="glass card"><h3>Suggested for today</h3>
          {sug ? <><p className="small muted" style={{ margin: '6px 0 12px' }}>{sug.plan}</p><div className="col" style={{ gap: 8 }}>{sug.picks.map((p) => <a key={p.title} className="task" href={p.url} target="_blank" rel="noreferrer" style={{ display: 'block' }}><div className="row between"><b className="small">{p.title}</b><span className={`badge ${p.difficulty === 'Easy' ? 'ok' : p.difficulty === 'Medium' ? 'warn' : 'bad'}`}>{p.difficulty}</span></div><div className="tiny faint" style={{ marginTop: 4 }}>{p.topic} · {p.why}</div></a>)}</div></> : <div className="row" style={{ marginTop: 12 }}><Spinner /> <span className="muted small">Picking problems…</span></div>}
        </div>
        <div className="glass card"><h3>Weakest core topics</h3><p className="tiny faint" style={{ marginBottom: 10 }}>Practise these next</p>
          <div className="col" style={{ gap: 10 }}>{d.focus_topics?.map((x) => <div key={x.name}><div className="row between tiny"><span>{x.name}</span><b>{x.solved} solved</b></div><ProgressBar value={Math.min(x.solved, 30)} max={30} /></div>)}</div>
          {!d.focus_topics?.length && <p className="muted small">No topic data available.</p>}
        </div>
      </div>
      {!!d.recent?.length && <div className="glass card"><h3 style={{ marginBottom: 10 }}>Recent accepted</h3><div className="col" style={{ gap: 6 }}>{d.recent.map((r) => <a key={r.at + r.title} className="row between small" href={r.url} target="_blank" rel="noreferrer"><span>{r.title}</span><span className="faint tiny">{timeAgo(r.at)}</span></a>)}</div></div>}
      {d.calendar && <div className="glass card"><h3 style={{ marginBottom: 12 }}>Submission calendar</h3><Heatmap days={d.calendar} kind="lc" /></div>}
      {d.warnings?.map((w) => <p key={w} className="tiny faint">⚠ {w}</p>)}
    </div>
  );
}

/* ------------------------------------------------------------------ LinkedIn */
interface LiSug { skills_to_add: { skill: string; why: string }[]; headline: string; about_tips: string[]; post_ideas: { title: string; angle: string }[]; profile_actions: string[] }
function LinkedInTab({ toast, onChange }: TabProps) {
  const [d, setD] = useState<LinkedInData | null>(null);
  const [sug, setSug] = useState<LiSug | null>(null);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const load = useCallback(async () => {
    const r = await api<LinkedInData>('/devxp/linkedin'); setD(r); setUrl(r.url || '');
    if (r.connected) api<LiSug>('/devxp/linkedin/suggestions').then(setSug).catch(() => undefined);
  }, []);
  useEffect(() => { load().catch((e) => toast(e.message)); }, [load, toast]);
  const run = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); try { await fn(); await load(); onChange(); toast(ok); } catch (e) { toast((e as ApiError).message); } finally { setBusy(false); } };
  if (!d) return <Skeleton h={260} />;
  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="alert"><span className="small">LinkedIn does not allow apps to read posts, likes or connections through an API (and scraping breaks its terms). DEV/XP uses <b>your own data export</b> from LinkedIn plus a quick check-in button — it stays private to you.</span></div>
      <div className="grid g2">
        <div className="glass card"><div className="row"><LinkedinIcon size={22} /><h3>1. Your profile link</h3></div>
          <div className="row" style={{ marginTop: 12 }}><input className="input" placeholder="https://www.linkedin.com/in/your-name" value={url} onChange={(e) => setUrl(e.target.value)} /><button className="btn primary" disabled={busy || !url.trim()} onClick={() => run(() => api('/devxp/linkedin/url', { method: 'PUT', body: { url } }), 'Saved')}>Save</button></div>
          {d.url && <a className="tiny grad-text" href={d.url} target="_blank" rel="noreferrer" style={{ display: 'inline-block', marginTop: 10 }}>Open profile <ExternalLink size={11} /></a>}
        </div>
        <div className="glass card"><h3>2. Import your data</h3>
          <ol className="tiny muted" style={{ margin: '8px 0 12px', paddingLeft: 18 }}><li>LinkedIn → Settings → Data privacy → <b>Get a copy of your data</b></li><li>Pick Connections, Skills, Posts (Shares), Reactions, Profile → Request archive</li><li>Download the .zip from the email and upload it here (data stays on your server)</li></ol>
          <input ref={file} type="file" accept=".zip,.csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (!f) return; const form = new FormData(); form.append('file', f); run(() => api('/devxp/linkedin/import', { method: 'POST', form }), 'Import complete'); e.target.value = ''; }} />
          <div className="row wrap"><button className="btn" disabled={busy} onClick={() => file.current?.click()}>{busy ? <Spinner /> : <Upload size={15} />} Upload export (.zip / .csv)</button>
            <button className="btn" disabled={busy} onClick={() => run(() => api('/devxp/linkedin/checkin', { method: 'POST' }), 'Activity recorded')}><CheckCircle2 size={15} /> I was active today</button></div>
        </div>
      </div>
      {d.connected && <>
        <div className="grid g4">
          <div className="glass stat"><div className="k">Profile strength</div><div className="row" style={{ marginTop: 6 }}><Ring percent={d.profile_strength ?? 0} size={64} stroke={7} label={d.profile_strength ?? 0} /></div></div>
          {[['Connections', d.connections], ['Posts', d.posts], ['Reactions', d.reactions]].map(([k, v]) => <Tilt key={String(k)} className="glass stat" max={4}><div className="k">{k}</div><div className="v">{v ?? '—'}</div><div className="tiny faint">{k === 'Posts' && d.posts_90d != null ? `${d.posts_90d} in last 90 days` : k === 'Connections' && d.new_connections_30d != null ? `+${d.new_connections_30d} in 30 days` : ' '}</div></Tilt>)}
        </div>
        <div className={`alert ${d.inactive_week ? 'bad' : ''}`} style={!d.inactive_week ? { borderColor: 'rgba(52,211,153,.4)', background: 'rgba(52,211,153,.08)' } : {}}>
          {d.inactive_week ? <Flame color="var(--bad)" /> : <CheckCircle2 color="var(--ok)" />}<b>{d.last_activity_at ? `Last LinkedIn activity ${timeAgo(d.last_activity_at)}.` : 'No activity recorded yet.'} {d.inactive_week ? 'Post an update or comment on a few posts this week.' : 'Nice consistency.'}</b>
        </div>
        <div className="grid g2">
          <div className="glass card"><h3>Your skills ({d.skills?.length ?? 0})</h3><div className="row wrap" style={{ marginTop: 10 }}>{d.skills?.length ? d.skills.slice(0, 30).map((s) => <span key={s} className="chip">{s}</span>) : <span className="muted small">Import Skills.csv to see them.</span>}</div></div>
          <div className="glass card"><h3>Improve your profile</h3><ul className="small muted" style={{ paddingLeft: 18, margin: '10px 0 0' }}>{(sug?.profile_actions?.length ? sug.profile_actions : d.strength_tips || []).map((t) => <li key={t} style={{ marginBottom: 6 }}>{t}</li>)}</ul></div>
        </div>
        {sug && <div className="grid g2">
          <div className="glass card"><h3>Skills to add</h3><div className="col" style={{ gap: 8, marginTop: 10 }}>{sug.skills_to_add.map((s) => <div key={s.skill} className="task"><div><b className="small">{s.skill}</b><div className="tiny faint">{s.why}</div></div></div>)}</div>
            <div className="small" style={{ marginTop: 14 }}><b>Headline idea:</b> <span className="muted">{sug.headline}</span></div></div>
          <div className="glass card"><h3>Post ideas</h3><div className="col" style={{ gap: 8, marginTop: 10 }}>{sug.post_ideas.map((p) => <div key={p.title} className="task"><div><b className="small">{p.title}</b><div className="tiny faint">{p.angle}</div></div></div>)}</div></div>
        </div>}
        <div><button className="btn danger sm" onClick={() => confirm('Remove LinkedIn data?') && run(() => api('/devxp/linkedin', { method: 'DELETE' }), 'Removed')}><Trash2 size={14} /> Remove LinkedIn data</button></div>
      </>}
    </div>
  );
}

/* ------------------------------------------------------------------ Reminders */
function RemindersTab({ toast }: { toast: (m: string) => void }) {
  const [s, setS] = useState<{ timezone: string; reminder_hour: number; notify_email: boolean } | null>(null);
  const [perm, setPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'denied');
  useEffect(() => { api<typeof s>('/devxp/integrations/settings').then(setS).catch((e) => toast(e.message)); }, [toast]);
  if (!s) return <Skeleton h={200} />;
  const save = async (patch: Partial<NonNullable<typeof s>>) => {
    try { setS(await api('/devxp/integrations/settings', { method: 'PUT', body: patch })); toast('Saved'); } catch (e) { toast((e as ApiError).message); }
  };
  return (
    <div className="glass card" style={{ maxWidth: 640 }}>
      <h3>Daily reminders</h3>
      <p className="muted small" style={{ margin: '6px 0 16px' }}>At your reminder time DEV/XP checks whether you committed, solved a LeetCode problem and finished today's roadmap tasks, and creates a notification (plus an email if enabled). LinkedIn is checked weekly.</p>
      <div className="grid g2">
        <label className="field">Reminder time<select className="select" value={s.reminder_hour} onChange={(e) => save({ reminder_hour: Number(e.target.value) })}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}</select></label>
        <label className="field">Timezone<input className="input" defaultValue={s.timezone} onBlur={(e) => e.target.value !== s.timezone && save({ timezone: e.target.value })} /></label>
      </div>
      <label className="row small" style={{ gap: 10, marginBottom: 14 }}><input type="checkbox" checked={s.notify_email} onChange={(e) => save({ notify_email: e.target.checked })} /> Also email me the reminders</label>
      <button className="btn" disabled={perm === 'granted' || perm === 'denied'} onClick={async () => setPerm(await Notification.requestPermission())}><Bell size={15} /> {perm === 'granted' ? 'Browser alerts enabled' : perm === 'denied' ? 'Browser alerts blocked' : 'Enable browser alerts'}</button>
    </div>
  );
}
