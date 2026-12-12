import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Sparkles, X } from 'lucide-react';
import { ApiError, api } from '../api';
import { useAuth } from '../auth';
import { Tilt } from '../components/Tilt';
import { Spinner } from '../components/ui';
import type { Profile } from '../types';

const GOALS = [
  ['AI / Machine Learning Engineer', 'ML, deep learning, GenAI apps'], ['Full-Stack Developer', 'React + APIs + databases'],
  ['Backend Developer', 'APIs, systems, scaling'], ['Frontend Developer', 'UI, React, performance'],
  ['Data Scientist', 'Analysis, stats, modelling'], ['DevOps / Cloud Engineer', 'CI/CD, Docker, cloud'],
  ['Mobile App Developer', 'Android / iOS / Flutter'], ['Software Engineer (DSA + Systems)', 'Product-company interviews'],
];
const LEVELS = [['Beginner', 'Just getting started'], ['Intermediate', 'Built a few projects'], ['Advanced', 'Comfortable, aiming higher']];
const TARGETS = ['Get an internship', 'Land my first job', 'Switch to a new role', 'Crack a top product company', 'Build and ship my own product'];
const TIMELINES = ['4 weeks', '8 weeks', '3 months', '4 months', '6 months'];
const TIMES = ['30–60 minutes', '1–2 hours', '2–3 hours', '3+ hours'];
const SUGGEST: Record<string, string[]> = {
  'AI / Machine Learning Engineer': ['Python', 'NumPy', 'Pandas', 'PyTorch', 'scikit-learn', 'SQL', 'Git', 'FastAPI', 'LLM APIs'],
  'Full-Stack Developer': ['JavaScript', 'TypeScript', 'React', 'Node.js', 'SQL', 'Git', 'HTML/CSS', 'REST APIs'],
  'Backend Developer': ['Python', 'FastAPI', 'SQL', 'PostgreSQL', 'Docker', 'Git', 'REST APIs', 'Redis'],
  'Frontend Developer': ['HTML/CSS', 'JavaScript', 'TypeScript', 'React', 'Tailwind', 'Git'],
  'Data Scientist': ['Python', 'Pandas', 'SQL', 'Statistics', 'scikit-learn', 'Matplotlib'],
  'DevOps / Cloud Engineer': ['Linux', 'Docker', 'Git', 'AWS', 'CI/CD', 'Bash', 'Kubernetes'],
  'Mobile App Developer': ['Dart', 'Flutter', 'Kotlin', 'Git', 'REST APIs'],
};
const DEFAULT_SKILLS = ['Python', 'Java', 'C++', 'JavaScript', 'SQL', 'Git', 'DSA'];

export default function Onboarding() {
  const { user, ready } = useAuth();
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [custom, setCustom] = useState('');
  const [customGoal, setCustomGoal] = useState('');
  const [form, setForm] = useState<Profile>({ career_goal: '', experience_level: 'Intermediate', experience: '', target: TARGETS[0], timeline: '3 months', daily_time: '1–2 hours', skills: [] });
  const [exists, setExists] = useState(false);

  useEffect(() => {
    if (!user) return;
    api<Profile>(`/devxp/profile/${user.id}`).then((p) => { setExists(true); setForm(p); }).catch(() => undefined);
  }, [user]);

  if (ready && !user) return <Navigate to="/login" replace />;
  const goal = customGoal.trim() || form.career_goal;
  const pool = Array.from(new Set([...(SUGGEST[form.career_goal] || DEFAULT_SKILLS), ...form.skills]));
  const toggle = (s: string) => setForm({ ...form, skills: form.skills.includes(s) ? form.skills.filter((x) => x !== s) : [...form.skills, s] });
  const addCustom = () => { const s = custom.trim(); if (s && !form.skills.includes(s)) setForm({ ...form, skills: [...form.skills, s] }); setCustom(''); };
  const canNext = step === 0 ? !!goal : step === 1 ? form.experience.trim().length >= 10 : true;

  async function finish() {
    if (!user) return;
    setBusy(true); setError('');
    const body = { ...form, career_goal: goal };
    try {
      if (exists) await api(`/devxp/profile/${user.id}`, { method: 'PUT', body });
      else await api(`/devxp/profile/${user.id}`, { method: 'POST', body });
      await api('/devxp/roadmap/generate', { method: 'POST' });
      nav('/app/roadmap', { replace: true });
    } catch (err) { setError((err as ApiError).message); setBusy(false); }
  }

  const steps = ['Goal', 'About you', 'Time', 'Skills'];
  return (
    <div className="ob">
      <div className="row between" style={{ marginBottom: 22 }}><span className="logo"><b>XP</b> DEV/XP</span><span className="muted small">Step {step + 1} of 4</span></div>
      <div className="row" style={{ gap: 8, marginBottom: 26 }}>{steps.map((s, i) => <div key={s} style={{ flex: 1 }}><div className="bar" style={{ height: 6 }}><i style={{ width: i <= step ? '100%' : '0%' }} /></div><div className="tiny muted" style={{ marginTop: 6 }}>{s}</div></div>)}</div>
      <Tilt className="glass card" max={2}>
        <div style={{ padding: 8 }}>
          {step === 0 && <>
            <h2 className="page-title">What do you want to become?</h2><p className="muted" style={{ margin: '6px 0 18px' }}>Your whole roadmap is built around this.</p>
            <div className="grid g2">{GOALS.map(([g, d]) => <button key={g} className={`choice ${form.career_goal === g && !customGoal ? 'on' : ''}`} onClick={() => { setForm({ ...form, career_goal: g }); setCustomGoal(''); }}><b>{g}</b><span>{d}</span></button>)}</div>
            <label className="field" style={{ marginTop: 16 }}>Something else?<input className="input" placeholder="e.g. Quant Developer, Game Developer" value={customGoal} onChange={(e) => setCustomGoal(e.target.value)} /></label>
          </>}
          {step === 1 && <>
            <h2 className="page-title">Tell us about you</h2><p className="muted" style={{ margin: '6px 0 18px' }}>The AI uses this to skip what you know and go deeper where it counts.</p>
            <div className="grid g3" style={{ marginBottom: 16 }}>{LEVELS.map(([l, d]) => <button key={l} className={`choice ${form.experience_level === l ? 'on' : ''}`} onClick={() => setForm({ ...form, experience_level: l })}><b>{l}</b><span>{d}</span></button>)}</div>
            <label className="field">What have you studied or built so far?<textarea className="textarea" placeholder="e.g. 3rd-year CSE student. Built a Streamlit dashboard and a FastAPI backend. Know Python and basic SQL, weak in DSA." value={form.experience} onChange={(e) => setForm({ ...form, experience: e.target.value })} /></label>
            <label className="field">Your target<select className="select" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })}>{TARGETS.map((t) => <option key={t}>{t}</option>)}</select></label>
          </>}
          {step === 2 && <>
            <h2 className="page-title">How much time do you have?</h2><p className="muted" style={{ margin: '6px 0 18px' }}>Be realistic. A plan you finish beats a plan you abandon.</p>
            <div className="small muted" style={{ fontWeight: 600, marginBottom: 8 }}>Timeline</div>
            <div className="row wrap" style={{ marginBottom: 20 }}>{TIMELINES.map((t) => <button key={t} className={`chip ${form.timeline === t ? 'on' : ''}`} onClick={() => setForm({ ...form, timeline: t })}>{t}</button>)}</div>
            <div className="small muted" style={{ fontWeight: 600, marginBottom: 8 }}>Time per day</div>
            <div className="row wrap">{TIMES.map((t) => <button key={t} className={`chip ${form.daily_time === t ? 'on' : ''}`} onClick={() => setForm({ ...form, daily_time: t })}>{t}</button>)}</div>
          </>}
          {step === 3 && <>
            <h2 className="page-title">Skills you already have</h2><p className="muted" style={{ margin: '6px 0 18px' }}>Pick what you're comfortable with (optional).</p>
            <div className="row wrap">{pool.map((s) => <button key={s} className={`chip ${form.skills.includes(s) ? 'on' : ''}`} onClick={() => toggle(s)}>{s}{form.skills.includes(s) && <X size={12} />}</button>)}</div>
            <div className="row" style={{ marginTop: 16 }}><input className="input" placeholder="Add another skill" value={custom} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } }} /><button className="btn" onClick={addCustom}>Add</button></div>
            <div className="glass" style={{ padding: 14, marginTop: 20 }}><div className="small"><b>{goal}</b> · {form.experience_level} · {form.timeline} · {form.daily_time}/day</div></div>
          </>}
          {error && <div className="err" style={{ marginTop: 14 }}>{error}</div>}
          <div className="row between" style={{ marginTop: 24 }}>
            <button className="btn ghost" disabled={step === 0 || busy} onClick={() => setStep(step - 1)}><ArrowLeft size={16} /> Back</button>
            {step < 3 ? <button className="btn primary" disabled={!canNext} onClick={() => setStep(step + 1)}>Next <ArrowRight size={16} /></button>
              : <button className="btn primary" disabled={busy} onClick={finish}>{busy ? <Spinner /> : <><Sparkles size={16} /> Generate my roadmap</>}</button>}
          </div>
        </div>
      </Tilt>
    </div>
  );
}
