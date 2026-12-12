import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, Clock, Edit3, Flame, MapPin, Save, Sparkles, Target, X } from 'lucide-react';
import { ApiError, api } from '../api';
import { useAuth } from '../auth';
import { useData } from '../data';
import { GithubIcon, LeetcodeIcon, LinkedinIcon } from '../components/Brand';
import { Tilt } from '../components/Tilt';
import { Spinner, initials, useToast } from '../components/ui';
import type { Profile as P, User } from '../types';

const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
const TARGETS = ['Get an internship', 'Land my first job', 'Switch to a new role', 'Crack a top product company', 'Build and ship my own product'];
const TIMELINES = ['4 weeks', '8 weeks', '3 months', '4 months', '6 months'];
const TIMES = ['30–60 minutes', '1–2 hours', '2–3 hours', '3+ hours'];

export default function Profile() {
  const { user, setUser } = useAuth();
  const { data, reload } = useData();
  const toast = useToast();
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(user?.name || '');
  const [form, setForm] = useState<P | null>(data?.profile ?? null);
  const [skill, setSkill] = useState('');
  if (!data || !user || !form) return null;
  const p = data.profile!;
  const avatar = user.github_avatar_url || user.google_avatar_url;
  const gh = data.github, lc = data.leetcode, li = data.linkedin, rm = data.roadmap;

  async function save() {
    setBusy(true);
    try {
      if (name.trim() && name !== user!.name) setUser(await api<User>('/devxp/me', { method: 'PATCH', body: { name } }));
      await api(`/devxp/profile/${user!.id}`, { method: 'PUT', body: form });
      await reload(); setEdit(false);
      toast.show('Profile saved. Regenerate your roadmap to apply the changes.');
    } catch (e) { toast.show((e as ApiError).message); } finally { setBusy(false); }
  }
  const addSkill = () => { const s = skill.trim(); if (s && !form.skills.includes(s)) setForm({ ...form, skills: [...form.skills, s] }); setSkill(''); };

  return (
    <div className="col" style={{ gap: 20, maxWidth: 980 }}>
      <Tilt className="glass" max={2} style={{ overflow: 'hidden' }}>
        <div className="profile-banner" />
        <div style={{ padding: '0 28px 26px' }}>
          <div className="row between wrap" style={{ alignItems: 'flex-end' }}>
            {avatar ? <img className="profile-avatar" src={avatar} alt="" referrerPolicy="no-referrer" /> : <div className="profile-avatar">{initials(user.name)}</div>}
            {!edit ? <button className="btn" onClick={() => setEdit(true)}><Edit3 size={15} /> Edit profile</button> : <div className="row"><button className="btn ghost" onClick={() => { setEdit(false); setForm(p); setName(user.name); }}><X size={15} /> Cancel</button><button className="btn primary" onClick={save} disabled={busy}>{busy ? <Spinner /> : <><Save size={15} /> Save</>}</button></div>}
          </div>
          <div style={{ marginTop: 14 }}>
            {edit ? <input className="input" style={{ fontSize: 22, fontWeight: 800, maxWidth: 360 }} value={name} onChange={(e) => setName(e.target.value)} aria-label="Name" /> : <h1 style={{ fontSize: 30, letterSpacing: '-.025em' }}>{user.name}</h1>}
            <p className="grad-text" style={{ fontWeight: 700, fontSize: 17, marginTop: 2 }}>{edit ? '' : p.career_goal}</p>
            <div className="row wrap" style={{ marginTop: 10, gap: 8 }}>
              <span className="badge"><Target size={12} /> {p.experience_level}</span><span className="badge"><Briefcase size={12} /> {p.target}</span>
              <span className="badge"><Clock size={12} /> {p.daily_time} / day</span><span className="badge"><MapPin size={12} /> {data.settings.timezone}</span>
            </div>
            <div className="row wrap" style={{ marginTop: 14 }}>
              {gh.connected && gh.profile_url && <a className="chip" href={gh.profile_url} target="_blank" rel="noreferrer"><GithubIcon size={14} />{gh.username}</a>}
              {lc.connected && lc.profile_url && <a className="chip" href={lc.profile_url} target="_blank" rel="noreferrer"><LeetcodeIcon size={14} />{lc.username}</a>}
              {li.url && <a className="chip" href={li.url} target="_blank" rel="noreferrer"><LinkedinIcon size={14} />LinkedIn</a>}
              {!gh.connected && !lc.connected && !li.url && <Link to="/app/integrations" className="chip">+ Connect your accounts</Link>}
            </div>
          </div>
        </div>
      </Tilt>

      <div className="grid g4">
        {[['Roadmap', `${rm?.stats.percent ?? 0}%`], ['Study streak', `${rm?.streak.current ?? 0} d`], ['LeetCode solved', lc.solved?.all ?? '—'], ['Repositories', gh.repository_count ?? '—']].map(([k, v]) => <Tilt key={String(k)} className="glass stat" max={5}><div className="k">{k}</div><div className="v">{v}</div></Tilt>)}
      </div>

      <div className="grid g2" style={{ gridTemplateColumns: 'minmax(0,1.2fr) minmax(0,1fr)' }}>
        <div className="glass card">
          <h3>About</h3>
          {edit ? <textarea className="textarea" style={{ marginTop: 10 }} value={form.experience} onChange={(e) => setForm({ ...form, experience: e.target.value })} /> : <p className="muted" style={{ marginTop: 8, whiteSpace: 'pre-wrap' }}>{p.experience || 'Add a few lines about what you have built and learned.'}</p>}
          <h3 style={{ marginTop: 22 }}>Skills</h3>
          <div className="row wrap" style={{ marginTop: 10 }}>
            {(edit ? form : p).skills.map((s) => <span key={s} className="chip on" style={edit ? {} : { background: 'var(--card2)', color: 'var(--text)', border: '1px solid var(--line)' }}>{s}{edit && <button style={{ background: 'none', border: 0, padding: 0, display: 'grid' }} onClick={() => setForm({ ...form, skills: form.skills.filter((x) => x !== s) })} aria-label={`Remove ${s}`}><X size={12} /></button>}</span>)}
            {!(edit ? form : p).skills.length && <span className="muted small">No skills added yet.</span>}
          </div>
          {edit && <div className="row" style={{ marginTop: 12 }}><input className="input" placeholder="Add a skill" value={skill} onChange={(e) => setSkill(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSkill(); } }} /><button className="btn" onClick={addSkill}>Add</button></div>}
        </div>
        <div className="glass card">
          <h3>Learning plan</h3>
          {edit ? <div style={{ marginTop: 10 }}>
            <label className="field">Career goal<input className="input" value={form.career_goal} onChange={(e) => setForm({ ...form, career_goal: e.target.value })} /></label>
            <label className="field">Level<select className="select" value={form.experience_level} onChange={(e) => setForm({ ...form, experience_level: e.target.value })}>{LEVELS.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="field">Target<select className="select" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })}>{[...new Set([form.target, ...TARGETS])].map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="field">Timeline<select className="select" value={form.timeline} onChange={(e) => setForm({ ...form, timeline: e.target.value })}>{[...new Set([form.timeline, ...TIMELINES])].map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="field">Time per day<select className="select" value={form.daily_time} onChange={(e) => setForm({ ...form, daily_time: e.target.value })}>{[...new Set([form.daily_time, ...TIMES])].map((x) => <option key={x}>{x}</option>)}</select></label>
          </div> : <div className="col" style={{ marginTop: 12, gap: 10 }}>
            {[['Goal', p.career_goal], ['Level', p.experience_level], ['Target', p.target], ['Timeline', p.timeline], ['Daily time', p.daily_time]].map(([k, v]) => <div key={k} className="row between small"><span className="muted">{k}</span><b style={{ textAlign: 'right' }}>{v}</b></div>)}
            {rm && <div className="row between small"><span className="muted">Roadmap</span><b>{rm.stats.completed}/{rm.stats.total} tasks</b></div>}
            <Link to="/app/roadmap" className="btn sm" style={{ marginTop: 6 }}><Sparkles size={14} /> {rm ? 'Open / regenerate roadmap' : 'Generate roadmap'}</Link>
            {rm?.streak.current ? <p className="tiny faint"><Flame size={12} color="var(--warn)" /> {rm.streak.current}-day study streak</p> : null}
          </div>}
        </div>
      </div>
      {toast.node}
    </div>
  );
}
