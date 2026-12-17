import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Bot, ExternalLink, FileText, Flame, FolderGit2, Plug } from 'lucide-react';
import { api, timeAgo } from '../api';
import { useData } from '../data';
import { GithubIcon, LeetcodeIcon, LinkedinIcon } from '../components/Brand';
import { Tilt } from '../components/Tilt';
import { Check1, Heatmap, ProgressBar, Ring, StatusBadge, useToast } from '../components/ui';

export default function Dashboard() {
  const { data, reload } = useData();
  const toast = useToast();
  if (!data) return null;
  const { roadmap: rm, github: gh, leetcode: lc, linkedin: li, profile } = data;
  const ghOn = gh.connected && !gh.error, lcOn = lc.connected && !lc.error;

  const alerts: { text: string; to: string }[] = [];
  if (ghOn && !gh.committed_today) alerts.push({ text: `No commit today yet${gh.current_streak ? ` — protect your ${gh.current_streak}-day streak` : ''}.`, to: '/app/integrations?tab=github' });
  if (lcOn && !lc.solved_today) alerts.push({ text: `No LeetCode problem solved today${lc.daily_challenge ? ` — try "${lc.daily_challenge.title}"` : ''}.`, to: '/app/integrations?tab=leetcode' });
  if (li.connected && li.inactive_week) alerts.push({ text: 'No LinkedIn activity in the last 7 days.', to: '/app/integrations?tab=linkedin' });

  async function toggle(key: string, done: boolean) {
    try { await api('/devxp/roadmap/tasks', { method: 'PATCH', body: { task_key: key, completed: !done } }); await reload(); }
    catch (e: any) { toast.show(e.message); }
  }

  return (
    <div className="col" style={{ gap: 20 }}>
      <div><h1 className="page-title">Overview</h1><p className="muted small">{profile?.career_goal} · {profile?.timeline} plan · {profile?.daily_time}/day</p></div>

      {alerts.map((a) => (
        <Link key={a.text} to={a.to} className="alert bad"><AlertTriangle size={18} color="var(--bad)" /><span style={{ flex: 1 }}>{a.text}</span><ArrowRight size={16} /></Link>
      ))}

      <div className="grid g4">
        <Tilt className="glass stat"><div className="row between"><div><div className="k">Roadmap</div><div className="v">{rm?.stats.percent ?? 0}%</div><div className="tiny faint">{rm?.stats.completed ?? 0} / {rm?.stats.total ?? 0} tasks</div></div><Ring percent={rm?.stats.percent ?? 0} size={70} stroke={8} label="" /></div></Tilt>
        <Tilt className="glass stat"><div className="k">Study streak</div><div className="v row" style={{ gap: 8 }}><Flame color="var(--warn)" />{rm?.streak.current ?? 0}<span className="muted small" style={{ fontWeight: 500 }}>days</span></div><div className="tiny faint">Best {rm?.streak.longest ?? 0} · {rm?.streak.done_today ? 'done today ✓' : 'nothing ticked today'}</div></Tilt>
        <Tilt className="glass stat"><div className="row between"><div className="k">GitHub today</div><GithubIcon size={16} /></div><div style={{ marginTop: 12 }}>{ghOn ? <StatusBadge ok={!!gh.committed_today} yes="Committed" no="No commit yet" /> : <Link to="/app/integrations?tab=github" className="badge">Connect</Link>}</div><div className="tiny faint" style={{ marginTop: 8 }}>{ghOn ? `Streak ${gh.current_streak ?? 0} · last commit ${timeAgo(gh.last_commit_at)}` : 'Track commits & streak'}</div></Tilt>
        <Tilt className="glass stat"><div className="row between"><div className="k">LeetCode today</div><LeetcodeIcon size={16} /></div><div style={{ marginTop: 12 }}>{lcOn ? <StatusBadge ok={!!lc.solved_today} yes="Solved" no="Not solved yet" /> : <Link to="/app/integrations?tab=leetcode" className="badge">Connect</Link>}</div><div className="tiny faint" style={{ marginTop: 8 }}>{lcOn ? `${lc.solved?.all ?? 0} solved · streak ${lc.streak ?? 0}` : 'Track problems & streak'}</div></Tilt>
      </div>

      <div className="grid g2" style={{ gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,1fr)' }}>
        <div className="glass card">
          <div className="row between" style={{ marginBottom: 12 }}>
            <div><h3>Today's plan</h3>{rm?.status === 'ready' && <div className="tiny muted">Week {rm.today.week} · Day {rm.today.day}{rm.today.focus ? ` — ${rm.today.focus}` : ''}</div>}</div>
            <Link to="/app/roadmap" className="btn sm">Full roadmap <ArrowRight size={14} /></Link>
          </div>
          {!rm && <div className="empty">No roadmap yet. <Link to="/app/roadmap" className="grad-text">Generate one</Link></div>}
          {rm?.status === 'generating' && <div className="empty">Your AI roadmap is being generated ({rm.weeks_done}/{rm.total_weeks} weeks)…</div>}
          {rm?.status === 'failed' && <div className="err">Roadmap generation failed. Open the roadmap page and try again.</div>}
          {rm?.status === 'ready' && <div className="col" style={{ gap: 10 }}>
            {rm.today.tasks.map((t) => (
              <div key={t.key} className={`task ${t.done ? 'done' : ''}`}>
                <Check1 on={t.done} onClick={() => toggle(t.key, t.done)} />
                <div style={{ flex: 1 }}><div className="tt" style={{ fontWeight: 600, fontSize: 14.5 }}>{t.title}</div><div className="row tiny" style={{ marginTop: 5 }}><span className={`type ${t.type}`}>{t.type}</span><span className="faint">{t.minutes} min</span></div></div>
                <a className="iconbtn" style={{ width: 32, height: 32 }} target="_blank" rel="noreferrer" href={`https://www.youtube.com/results?search_query=${encodeURIComponent(t.search_query)}`} aria-label="Find a resource"><ExternalLink size={14} /></a>
              </div>
            ))}
            {rm.today.finished && <div className="okmsg">You reached the end of the plan. Great work! Regenerate for a new one.</div>}
          </div>}
        </div>
        <div className="glass card">
          <h3 style={{ marginBottom: 14 }}>Activity</h3>
          <div className="small muted" style={{ marginBottom: 6 }}>GitHub contributions</div>
          {ghOn ? <Heatmap days={data.github_calendar} /> : <div className="faint small">Connect GitHub to see this.</div>}
          <div className="small muted" style={{ margin: '16px 0 6px' }}>LeetCode submissions</div>
          {lcOn ? <Heatmap days={data.leetcode_calendar} kind="lc" /> : <div className="faint small">Connect LeetCode to see this.</div>}
        </div>
      </div>

      <div className="grid g3">
        <Tilt className="glass card">
          <div className="row between"><div className="row"><GithubIcon /><h3>GitHub</h3></div><Link to="/app/integrations?tab=github" className="faint tiny">Details</Link></div>
          {ghOn ? <div className="col" style={{ marginTop: 12, gap: 8 }}>
            <div className="row between small"><span className="muted">Repositories</span><b>{gh.repository_count}</b></div>
            <div className="row between small"><span className="muted">Commits (1 yr)</span><b>{gh.total_commits}</b></div>
            <div className="row between small"><span className="muted">Last commit</span><b>{timeAgo(gh.last_commit_at)}</b></div>
            <div className="row between small"><span className="muted">Streak</span><b>{gh.current_streak} days</b></div>
          </div> : <ConnectHint text="Repos, last commit, streak and daily commit check." to="/app/integrations?tab=github" error={gh.error} />}
        </Tilt>
        <Tilt className="glass card">
          <div className="row between"><div className="row"><LeetcodeIcon /><h3>LeetCode</h3></div><Link to="/app/integrations?tab=leetcode" className="faint tiny">Details</Link></div>
          {lcOn ? <div className="col" style={{ marginTop: 12, gap: 10 }}>
            {(['easy', 'medium', 'hard'] as const).map((d) => <div key={d}><div className="row between tiny"><span className="muted" style={{ textTransform: 'capitalize' }}>{d}</span><b>{lc.solved?.[d]} / {lc.totals?.[d]}</b></div><ProgressBar value={lc.solved?.[d] ?? 0} max={lc.totals?.[d] || 1} /></div>)}
            {lc.daily_challenge && <a className="tiny grad-text" href={lc.daily_challenge.url} target="_blank" rel="noreferrer">Daily: {lc.daily_challenge.title} ({lc.daily_challenge.difficulty}){lc.daily_challenge_done ? ' ✓' : ''}</a>}
          </div> : <ConnectHint text="Solved count, daily challenge and problem suggestions." to="/app/integrations?tab=leetcode" error={lc.error} />}
        </Tilt>
        <Tilt className="glass card">
          <div className="row between"><div className="row"><LinkedinIcon /><h3>LinkedIn</h3></div><Link to="/app/integrations?tab=linkedin" className="faint tiny">Details</Link></div>
          {li.connected ? <div className="col" style={{ marginTop: 12, gap: 8 }}>
            <div className="row between small"><span className="muted">Profile strength</span><b>{li.profile_strength ?? 0}/100</b></div>
            <div className="row between small"><span className="muted">Connections</span><b>{li.connections ?? '—'}</b></div>
            <div className="row between small"><span className="muted">Posts</span><b>{li.posts ?? '—'}</b></div>
            <div className="row between small"><span className="muted">Last activity</span><b>{li.last_activity_at ? timeAgo(li.last_activity_at) : 'unknown'}</b></div>
          </div> : <ConnectHint text="Profile strength, skills to add, post ideas and activity tracking." to="/app/integrations?tab=linkedin" />}
        </Tilt>
      </div>
      <div className="grid g3">
        {[[FolderGit2, 'Projects', 'Add projects, attach files, get AI ideas', '/app/projects'], [FileText, 'Resume builder', 'ATS score, live preview, PDF export', '/app/resume'], [Bot, 'Ask the assistant', 'DEV/XP, your roadmap, interviews', '/app/assistant']].map(([Icon, t, d, to]) => {
          const I = Icon as typeof Bot;
          return <Link key={to as string} to={to as string}><Tilt className="glass card" max={4}><div className="row"><div className="iconbtn" style={{ background: 'var(--grad)', color: 'var(--ink)', border: 0 }}><I size={18} /></div><div><b>{t as string}</b><div className="tiny muted">{d as string}</div></div><ArrowRight size={16} style={{ marginLeft: 'auto' }} /></div></Tilt></Link>;
        })}
      </div>
      {toast.node}
    </div>
  );
}

function ConnectHint({ text, to, error }: { text: string; to: string; error?: string }) {
  return <div style={{ marginTop: 12 }}><p className="muted small">{error ? `Problem: ${error}` : text}</p><Link to={to} className="btn sm" style={{ marginTop: 12 }}><Plug size={14} /> {error ? 'Fix connection' : 'Connect'}</Link></div>;
}
