import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Download, FileText, Plus, Printer, Sparkles, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, api } from '../api';
import { Ring, Skeleton, Spinner } from '../components/ui';
import type { Ats, Project, ResumeData } from '../types';

type Tpl = 'classic' | 'modern';
const emptyEdu = { school: '', degree: '', field: '', start: '', end: '', grade: '' };
const emptyExp = { company: '', role: '', location: '', start: '', end: '', bullets: [''] };
const err = (e: unknown) => toast.error((e as ApiError).message);

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

export default function Resume() {
  const q = useQuery({ queryKey: ['resume'], queryFn: () => api<{ data: ResumeData; template: Tpl; ats: Ats }>('/devxp/resume'), staleTime: Infinity });
  const projects = useQuery({ queryKey: ['projects'], queryFn: () => api<Project[]>('/devxp/projects') });
  const [data, setData] = useState<ResumeData | null>(null);
  const [tpl, setTpl] = useState<Tpl>('classic');
  const [jd, setJd] = useState('');
  const [ats, setAts] = useState<Ats | null>(null);
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [open, setOpen] = useState<string>('basics');
  const loaded = useRef(false);

  useEffect(() => { if (q.data && !loaded.current) { loaded.current = true; setData(q.data.data); setTpl(q.data.template); setAts(q.data.ats); } }, [q.data]);
  const set = useCallback((fn: (d: ResumeData) => void) => setData((prev) => { if (!prev) return prev; const n = structuredClone(prev); fn(n); return n; }), []);

  const dData = useDebounced(data, 1100), dJd = useDebounced(jd, 900);
  useEffect(() => { // auto-save
    if (!dData || !loaded.current) return;
    if (JSON.stringify(dData) === JSON.stringify(q.data?.data) && tpl === q.data?.template) return;
    setSaved('saving');
    api('/devxp/resume', { method: 'PUT', body: { data: dData, template: tpl } }).then(() => setSaved('saved')).catch((e) => { setSaved('idle'); err(e); });
  }, [dData, tpl]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // live ATS score
    if (!dData) return;
    api<Ats>('/devxp/resume/score', { method: 'POST', body: { data: dData, job_description: dJd || null } }).then(setAts).catch(() => undefined);
  }, [dData, dJd]);

  if (q.isLoading || !data) return <div className="grid g2"><Skeleton h={400} /><Skeleton h={400} /></div>;

  const ai = async (body: object) => api<{ summary?: string; bullets?: string[] }>('/devxp/resume/ai', { method: 'POST', body: { ...body, job_description: jd || null } });
  const text = () => {
    const p = data.personal;
    const L = [p.name, [p.email, p.phone, p.location].filter(Boolean).join(' | '), [p.linkedin, p.github, p.portfolio].filter(Boolean).join(' | '), '', data.summary && `SUMMARY\n${data.summary}`, '',
      data.education.length && 'EDUCATION', ...data.education.map((e) => `${e.degree} ${e.field}, ${e.school} (${e.start}–${e.end}) ${e.grade}`), '',
      data.experience.length && 'EXPERIENCE', ...data.experience.flatMap((e) => [`${e.role}, ${e.company} (${e.start}–${e.end})`, ...e.bullets.map((b) => `- ${b}`)]), '',
      data.projects.length && 'PROJECTS', ...data.projects.flatMap((e) => [`${e.name} | ${e.tech} ${e.link}`, ...e.bullets.map((b) => `- ${b}`)]), '',
      data.skills.length && 'SKILLS', ...data.skills.map((s) => `${s.category}: ${s.items.join(', ')}`)];
    return (L as unknown[]).filter((x) => typeof x === 'string').join('\n');
  };
  const dlTxt = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text()], { type: 'text/plain' })); a.download = `${data.personal.name || 'resume'}.txt`; a.click(); };

  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="row between wrap no-print">
        <div><h1 className="page-title">Resume builder</h1><p className="muted small">Single-column, ATS-friendly. Auto-saves as you type {saved === 'saving' ? '· saving…' : saved === 'saved' ? '· saved ✓' : ''}</p></div>
        <div className="row wrap">
          <div className="tabs" style={{ padding: 3 }}>{(['classic', 'modern'] as Tpl[]).map((t) => <button key={t} className={`tab ${tpl === t ? 'on' : ''}`} style={{ padding: '6px 14px', textTransform: 'capitalize' }} onClick={() => setTpl(t)}>{t}</button>)}</div>
          <button className="btn" onClick={dlTxt}><Download size={15} /> .txt</button>
          <button className="btn primary" onClick={() => window.print()}><Printer size={15} /> Download PDF</button>
        </div>
      </div>

      <div className="rs-grid">
        <div className="col rs-edit" style={{ gap: 12 }}>
          <Acc id="basics" title="Basics" open={open} setOpen={setOpen}>
            <div className="grid g2">{(['name', 'email', 'phone', 'location', 'headline', 'linkedin', 'github', 'portfolio'] as const).map((k) => (
              <label key={k} className="field" style={{ marginBottom: 0 }}>{k[0].toUpperCase() + k.slice(1)}<input className="input" value={data.personal[k]} onChange={(e) => set((d) => { d.personal[k] = e.target.value; })} placeholder={k === 'headline' ? 'AI/ML Engineer | Python, FastAPI' : k === 'linkedin' ? 'linkedin.com/in/you' : k === 'github' ? 'github.com/you' : ''} /></label>))}</div>
          </Acc>

          <Acc id="summary" title="Summary" open={open} setOpen={setOpen}>
            <textarea className="textarea" value={data.summary} maxLength={1200} onChange={(e) => set((d) => { d.summary = e.target.value; })} placeholder="2–3 lines: who you are, your strongest skills, what you want." />
            <div className="row between"><span className="tiny faint">{data.summary.split(/\s+/).filter(Boolean).length} words (aim for 25–75)</span>
              <AiBtn label="Write with AI" run={async () => { const r = await ai({ action: 'summary' }); if (r.summary) set((d) => { d.summary = r.summary!; }); }} /></div>
          </Acc>

          <Acc id="edu" title="Education" open={open} setOpen={setOpen}>
            {data.education.map((e, i) => (
              <div key={i} className="glass" style={{ padding: 12 }}><div className="grid g2">
                {(['school', 'degree', 'field', 'grade', 'start', 'end'] as const).map((k) => <label key={k} className="field" style={{ marginBottom: 0 }}>{k[0].toUpperCase() + k.slice(1)}<input className="input" value={e[k]} onChange={(ev) => set((d) => { d.education[i][k] = ev.target.value; })} placeholder={k === 'start' || k === 'end' ? '2024' : k === 'grade' ? 'CGPA 8.4' : ''} /></label>)}</div>
                <button className="btn sm danger" style={{ marginTop: 8 }} onClick={() => set((d) => { d.education.splice(i, 1); })}><Trash2 size={13} /> Remove</button></div>))}
            <button className="btn sm" onClick={() => set((d) => { d.education.push({ ...emptyEdu }); })}><Plus size={14} /> Add education</button>
          </Acc>

          <Acc id="exp" title="Experience / internships" open={open} setOpen={setOpen}>
            {data.experience.map((e, i) => (
              <div key={i} className="glass" style={{ padding: 12 }}><div className="grid g2">
                {(['role', 'company', 'location', 'start', 'end'] as const).map((k) => <label key={k} className="field" style={{ marginBottom: 0 }}>{k[0].toUpperCase() + k.slice(1)}<input className="input" value={e[k]} onChange={(ev) => set((d) => { d.experience[i][k] = ev.target.value; })} placeholder={k === 'start' || k === 'end' ? 'Jun 2026' : ''} /></label>)}</div>
                <Bullets list={e.bullets} onChange={(b) => set((d) => { d.experience[i].bullets = b; })} ai={(t) => ai({ action: 'bullet', text: t })} />
                <button className="btn sm danger" onClick={() => set((d) => { d.experience.splice(i, 1); })}><Trash2 size={13} /> Remove</button></div>))}
            <button className="btn sm" onClick={() => set((d) => { d.experience.push({ ...emptyExp, bullets: [''] }); })}><Plus size={14} /> Add experience</button>
          </Acc>

          <Acc id="proj" title="Projects" open={open} setOpen={setOpen}>
            {data.projects.map((e, i) => (
              <div key={i} className="glass" style={{ padding: 12 }}><div className="grid g2">
                {(['name', 'tech', 'link'] as const).map((k) => <label key={k} className="field" style={{ marginBottom: 0, gridColumn: k === 'link' ? 'span 2' : undefined }}>{k === 'tech' ? 'Tech stack' : k[0].toUpperCase() + k.slice(1)}<input className="input" value={e[k]} onChange={(ev) => set((d) => { d.projects[i][k] = ev.target.value; })} /></label>)}</div>
                <Bullets list={e.bullets} onChange={(b) => set((d) => { d.projects[i].bullets = b; })} ai={(t) => ai({ action: 'bullet', text: t })}
                  extra={e.project_id ? <AiBtn label="AI bullets from project" run={async () => { const r = await ai({ action: 'project_bullets', project_id: e.project_id }); set((d) => { d.projects[i].bullets = [...d.projects[i].bullets.filter(Boolean), ...(r.bullets ?? [])]; }); }} /> : null} />
                <button className="btn sm danger" onClick={() => set((d) => { d.projects.splice(i, 1); })}><Trash2 size={13} /> Remove</button></div>))}
            <div className="row wrap"><button className="btn sm" onClick={() => set((d) => { d.projects.push({ project_id: null, name: '', tech: '', link: '', bullets: [''] }); })}><Plus size={14} /> Blank project</button>
              {projects.data?.filter((p) => !data.projects.some((x) => x.project_id === p.id)).map((p) => (
                <button key={p.id} className="chip" onClick={() => set((d) => { d.projects.push({ project_id: p.id, name: p.title, tech: p.tech_stack.join(', '), link: p.repo_url || p.live_url || '', bullets: p.highlights.length ? [...p.highlights] : [''] }); })}><Plus size={12} /> {p.title}</button>))}</div>
            {!projects.data?.length && <p className="tiny faint">Tip: add projects on the Projects page, then pull them in here with one click.</p>}
          </Acc>

          <Acc id="skills" title="Skills" open={open} setOpen={setOpen}>
            {data.skills.map((s, i) => <SkillGroup key={i} group={s} onChange={(g) => set((d) => { d.skills[i] = g; })} onRemove={() => set((d) => { d.skills.splice(i, 1); })} />)}
            <button className="btn sm" onClick={() => set((d) => { d.skills.push({ category: '', items: [] }); })}><Plus size={14} /> Add skill group</button>
          </Acc>

          <Acc id="extra" title="Certifications & achievements" open={open} setOpen={setOpen}>
            {data.certifications.map((c, i) => <div key={i} className="row"><input className="input" value={c.name} placeholder="Certification" onChange={(e) => set((d) => { d.certifications[i].name = e.target.value; })} /><input className="input" style={{ maxWidth: 140 }} value={c.issuer} placeholder="Issuer" onChange={(e) => set((d) => { d.certifications[i].issuer = e.target.value; })} /><button className="iconbtn" onClick={() => set((d) => { d.certifications.splice(i, 1); })} aria-label="Remove"><X size={15} /></button></div>)}
            <button className="btn sm" onClick={() => set((d) => { d.certifications.push({ name: '', issuer: '', year: '' }); })}><Plus size={14} /> Add certification</button>
            {data.achievements.map((a, i) => <div key={i} className="row"><input className="input" value={a} onChange={(e) => set((d) => { d.achievements[i] = e.target.value; })} /><button className="iconbtn" onClick={() => set((d) => { d.achievements.splice(i, 1); })} aria-label="Remove"><X size={15} /></button></div>)}
            <button className="btn sm" onClick={() => set((d) => { d.achievements.push(''); })}><Plus size={14} /> Add achievement</button>
          </Acc>
        </div>

        <div className="rs-side">
          {ats && <div className="glass card no-print">
            <div className="row" style={{ gap: 18 }}>
              <Ring percent={ats.score} size={104} label={ats.score} sub={ats.grade} />
              <div style={{ flex: 1 }}><h3>ATS score</h3><p className="tiny muted">{ats.word_count} words{ats.jd ? ` · includes ${ats.jd.percent}% job match` : ''}</p>
                <p className="tiny faint" style={{ marginTop: 4 }}>Rule-based and explainable: contact, summary, impact bullets, keywords, education, projects, length.</p></div>
            </div>
            <div className="col" style={{ gap: 10, marginTop: 14 }}>{ats.breakdown.map((b) => (
              <details key={b.name}><summary className="row between small" style={{ cursor: 'pointer', listStyle: 'none' }}><span>{b.name}</span><b>{b.score}/{b.max}</b></summary>
                <div className="bar" style={{ margin: '6px 0' }}><i style={{ width: `${(b.score / b.max) * 100}%` }} /></div>
                {b.tips.length ? <ul className="tiny muted" style={{ paddingLeft: 16, margin: 0 }}>{b.tips.map((t) => <li key={t}>{t}</li>)}</ul> : <p className="tiny" style={{ color: 'var(--ok)' }}>Looks good ✓</p>}</details>))}</div>
          </div>}
          <details className="glass card no-print" open={!!jd}>
            <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Match a job description</summary><p className="tiny muted" style={{ margin: '8px 0' }}>Paste the JD to see which keywords you are missing. Only add skills you genuinely have.</p>
            <textarea className="textarea" value={jd} onChange={(e) => setJd(e.target.value)} maxLength={8000} placeholder="Paste the job description…" />
            {ats?.jd && <div style={{ marginTop: 10 }}><div className="row between small"><b>{ats.jd.percent}% keyword match</b><span className="faint tiny">{ats.jd.matched.length}/{ats.jd.total}</span></div><div className="bar" style={{ margin: '6px 0 10px' }}><i style={{ width: `${ats.jd.percent}%` }} /></div>
              {!!ats.jd.missing.length && <><div className="tiny muted">Missing:</div><div className="row wrap" style={{ gap: 6, marginTop: 4 }}>{ats.jd.missing.map((m) => <span key={m} className="badge bad">{m}</span>)}</div></>}
              {!!ats.jd.matched.length && <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>{ats.jd.matched.map((m) => <span key={m} className="badge ok">{m}</span>)}</div>}</div>}
          </details>
          <div className="paper-wrap"><Paper d={data} tpl={tpl} /></div>
        </div>
      </div>
    </div>
  );
}

function Acc({ id, title, open, setOpen, children }: { id: string; title: string; open: string; setOpen: (s: string) => void; children: ReactNode }) {
  const on = open === id;
  return <div className="acc"><button className="h" onClick={() => setOpen(on ? '' : id)} aria-expanded={on}><span>{title}</span><ChevronDown size={16} style={{ transform: on ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }} /></button>{on && <div className="b">{children}</div>}</div>;
}

function SkillGroup({ group, onChange, onRemove }: { group: { category: string; items: string[] }; onChange: (g: { category: string; items: string[] }) => void; onRemove: () => void }) {
  const [raw, setRaw] = useState(group.items.join(', '));
  return (
    <div className="glass" style={{ padding: 12 }}>
      <div className="row"><input className="input" style={{ maxWidth: 200 }} value={group.category} onChange={(e) => onChange({ ...group, category: e.target.value })} placeholder="Category (Languages)" />
        <button className="iconbtn" onClick={onRemove} aria-label="Remove category"><X size={15} /></button></div>
      <textarea className="textarea" style={{ minHeight: 56, marginTop: 8 }} value={raw} onChange={(e) => { setRaw(e.target.value); onChange({ ...group, items: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) }); }} placeholder="Python, SQL, FastAPI, Docker" />
    </div>
  );
}

function AiBtn({ label, run }: { label: string; run: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return <button className="btn sm" disabled={busy} onClick={async () => { setBusy(true); try { await run(); } catch (e) { err(e); } finally { setBusy(false); } }}>{busy ? <Spinner /> : <Sparkles size={14} />} {label}</button>;
}

function Bullets({ list, onChange, ai, extra }: { list: string[]; onChange: (b: string[]) => void; ai: (t: string) => Promise<{ bullets?: string[] }>; extra?: ReactNode }) {
  const [alts, setAlts] = useState<{ i: number; items: string[] } | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  return (
    <div className="col" style={{ gap: 8, margin: '10px 0' }}>
      <div className="small muted" style={{ fontWeight: 600 }}>Bullet points</div>
      {list.map((b, i) => (
        <div key={i}>
          <div className="row"><textarea className="textarea" style={{ minHeight: 44 }} rows={2} value={b} onChange={(e) => onChange(list.map((x, j) => (j === i ? e.target.value : x)))} placeholder="Built … using … that …" />
            <div className="col" style={{ gap: 6 }}>
              <button className="iconbtn" title="Improve with AI" aria-label="Improve with AI" disabled={busy === i} onClick={async () => { setBusy(i); try { const r = await ai(b); setAlts({ i, items: r.bullets ?? [] }); } catch (e) { err(e); } finally { setBusy(null); } }}>{busy === i ? <Spinner /> : <Sparkles size={15} />}</button>
              <button className="iconbtn" aria-label="Remove bullet" onClick={() => onChange(list.filter((_, j) => j !== i))}><X size={15} /></button></div></div>
          {alts?.i === i && <div className="col" style={{ gap: 6, marginTop: 6 }}>{alts.items.map((a) => <button key={a} className="task small" style={{ textAlign: 'left' }} onClick={() => { onChange(list.map((x, j) => (j === i ? a : x))); setAlts(null); }}>{a}</button>)}</div>}
        </div>))}
      <div className="row wrap"><button className="btn sm" onClick={() => onChange([...list, ''])}><Plus size={13} /> Add bullet</button>{extra}</div>
    </div>
  );
}

function Paper({ d, tpl }: { d: ResumeData; tpl: Tpl }) {
  const p = d.personal;
  const contact = [p.email, p.phone, p.location].filter(Boolean).join('  |  ');
  const links = [p.linkedin, p.github, p.portfolio].filter(Boolean).join('  |  ');
  const range = (a: string, b: string) => [a, b].filter(Boolean).join(' – ');
  return (
    <div className={`paper ${tpl}`}>
      <h1>{p.name || 'Your Name'}</h1>
      {p.headline && <div className="sub">{p.headline}</div>}
      {contact && <div className="sub">{contact}</div>}{links && <div className="sub">{links}</div>}
      {d.summary && <><h2>Summary</h2><div>{d.summary}</div></>}
      {d.education.some((e) => e.school) && <><h2>Education</h2>{d.education.filter((e) => e.school).map((e, i) => <div key={i}><div className="it"><span>{e.school}</span><span>{range(e.start, e.end)}</span></div><div className="dim">{[e.degree, e.field].filter(Boolean).join(', ')}{e.grade ? ` · ${e.grade}` : ''}</div></div>)}</>}
      {d.experience.some((e) => e.company || e.role) && <><h2>Experience</h2>{d.experience.filter((e) => e.company || e.role).map((e, i) => <div key={i}><div className="it"><span>{e.role}{e.company ? `, ${e.company}` : ''}</span><span>{range(e.start, e.end)}</span></div><ul>{e.bullets.filter(Boolean).map((b, j) => <li key={j}>{b}</li>)}</ul></div>)}</>}
      {d.projects.some((e) => e.name) && <><h2>Projects</h2>{d.projects.filter((e) => e.name).map((e, i) => <div key={i}><div className="it"><span>{e.name}{e.tech ? ` | ${e.tech}` : ''}</span><span>{e.link}</span></div><ul>{e.bullets.filter(Boolean).map((b, j) => <li key={j}>{b}</li>)}</ul></div>)}</>}
      {d.skills.some((s) => s.items.length) && <><h2>Skills</h2>{d.skills.filter((s) => s.items.length).map((s, i) => <div key={i}><b>{s.category ? `${s.category}: ` : ''}</b>{s.items.join(', ')}</div>)}</>}
      {d.certifications.some((c) => c.name) && <><h2>Certifications</h2><ul>{d.certifications.filter((c) => c.name).map((c, i) => <li key={i}>{c.name}{c.issuer ? `, ${c.issuer}` : ''}{c.year ? ` (${c.year})` : ''}</li>)}</ul></>}
      {d.achievements.some(Boolean) && <><h2>Achievements</h2><ul>{d.achievements.filter(Boolean).map((a, i) => <li key={i}>{a}</li>)}</ul></>}
    </div>
  );
}
export { FileText };
