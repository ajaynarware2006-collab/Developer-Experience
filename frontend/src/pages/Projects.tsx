import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, ExternalLink, FileText, FolderGit2, Image as ImageIcon, Lightbulb, Plus, RefreshCw, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, api, apiBlob, fmtSize } from '../api';
import { GithubIcon } from '../components/Brand';
import { Modal } from '../components/Modal';
import { Tilt } from '../components/Tilt';
import { Skeleton, Spinner } from '../components/ui';
import type { Project, ProjectFile, ProjectIdea } from '../types';

type Draft = Pick<Project, 'title' | 'description' | 'tech_stack' | 'repo_url' | 'live_url' | 'highlights' | 'status'> & { source?: string };
const EMPTY: Draft = { title: '', description: '', tech_stack: [], repo_url: '', live_url: '', highlights: [], status: 'in_progress' };
const STATUS = { idea: ['Idea', 'warn'], in_progress: ['In progress', 'acc'], completed: ['Completed', 'ok'] } as const;
const err = (e: unknown) => toast.error((e as ApiError).message);

export default function Projects() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'mine' | 'ideas'>('mine');
  const [editing, setEditing] = useState<Project | 'new' | null>(null);
  const [seed, setSeed] = useState<Draft>(EMPTY);
  const list = useQuery({ queryKey: ['projects'], queryFn: () => api<Project[]>('/devxp/projects') });
  const ideas = useQuery({ queryKey: ['project-ideas'], queryFn: () => api<{ ideas: ProjectIdea[]; template?: boolean; message?: string }>('/devxp/projects/suggestions'), enabled: tab === 'ideas' });
  const refresh = () => qc.invalidateQueries({ queryKey: ['projects'] });

  const importGh = useMutation({
    mutationFn: () => api<{ added: number }>('/devxp/projects/import-github', { method: 'POST' }),
    onSuccess: (r) => { toast.success(r.added ? `Imported ${r.added} project(s) from GitHub` : 'Nothing new to import'); refresh(); },
    onError: err,
  });
  const addIdea = useMutation({
    mutationFn: (i: ProjectIdea) => api<Project>('/devxp/projects', { method: 'POST', body: { title: i.title, description: i.pitch, tech_stack: i.tech_stack, highlights: i.resume_bullets, status: 'idea', source: 'ai' } }),
    onSuccess: () => { toast.success('Added to your projects'); refresh(); },
    onError: err,
  });
  const reIdeas = useMutation({
    mutationFn: () => api<{ ideas: ProjectIdea[] }>('/devxp/projects/suggestions?refresh=true'),
    onSuccess: (d) => qc.setQueryData(['project-ideas'], d), onError: err,
  });

  return (
    <div className="col" style={{ gap: 20 }}>
      <div className="row between wrap">
        <div><h1 className="page-title">Projects</h1><p className="muted small">Your portfolio: add projects, attach files, and get ideas that recruiters notice.</p></div>
        <div className="row wrap">
          <button className="btn" onClick={() => importGh.mutate()} disabled={importGh.isPending}>{importGh.isPending ? <Spinner /> : <GithubIcon size={15} />} Import from GitHub</button>
          <button className="btn primary" onClick={() => { setSeed(EMPTY); setEditing('new'); }}><Plus size={16} /> New project</button>
        </div>
      </div>
      <div className="tabs"><button className={`tab ${tab === 'mine' ? 'on' : ''}`} onClick={() => setTab('mine')}><FolderGit2 size={16} /> My projects{list.data ? ` (${list.data.length})` : ''}</button>
        <button className={`tab ${tab === 'ideas' ? 'on' : ''}`} onClick={() => setTab('ideas')}><Lightbulb size={16} /> AI ideas</button></div>

      {tab === 'mine' && (list.isLoading ? <div className="grid g3"><Skeleton /><Skeleton /><Skeleton /></div> : !list.data?.length ? (
        <div className="glass empty"><FolderGit2 size={36} style={{ margin: '0 auto 10px' }} /><h2>No projects yet</h2><p style={{ margin: '8px 0 16px' }}>Add your first project, import from GitHub, or grab an AI idea.</p>
          <div className="row" style={{ justifyContent: 'center' }}><button className="btn primary" onClick={() => setEditing('new')}><Plus size={16} /> New project</button><button className="btn" onClick={() => setTab('ideas')}><Lightbulb size={16} /> See ideas</button></div></div>
      ) : (
        <div className="grid g3">{list.data.map((p) => (
          <Tilt key={p.id} className="glass" max={4}><div className="pcard" onClick={() => setEditing(p)}>
            <div className="row between"><h3 style={{ wordBreak: 'break-word' }}>{p.title}</h3><span className={`badge ${STATUS[p.status][1]}`}>{STATUS[p.status][0]}</span></div>
            <p className="muted small" style={{ flex: 1, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{p.description || 'No description yet.'}</p>
            <div className="row wrap" style={{ gap: 6 }}>{p.tech_stack.slice(0, 5).map((t) => <span key={t} className="chip tiny">{t}</span>)}</div>
            <div className="row between tiny faint"><span><FileText size={12} style={{ verticalAlign: -2 }} /> {p.files.length} file{p.files.length === 1 ? '' : 's'}</span>
              <span className="row" style={{ gap: 8 }}>{p.repo_url && <a href={p.repo_url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} aria-label="Repository"><GithubIcon size={14} /></a>}{p.live_url && <a href={p.live_url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} aria-label="Live demo"><ExternalLink size={14} /></a>}</span></div>
          </div></Tilt>))}</div>
      ))}

      {tab === 'ideas' && (
        <div className="col" style={{ gap: 14 }}>
          <div className="row between wrap"><p className="muted small">Ideas tailored to your goal, level and skills. Refreshed every few days.</p>
            <button className="btn sm" onClick={() => reIdeas.mutate()} disabled={reIdeas.isPending}>{reIdeas.isPending ? <Spinner /> : <RefreshCw size={14} />} New ideas</button></div>
          {ideas.isLoading && <div className="grid g2"><Skeleton h={220} /><Skeleton h={220} /></div>}
          {ideas.data?.message && <div className="glass empty">{ideas.data.message}</div>}
          <div className="grid g2">{ideas.data?.ideas.map((i) => (
            <Tilt key={i.title} className="glass" max={3}><div style={{ padding: 20 }} className="col">
              <div className="row between"><h3>{i.title}</h3><span className={`badge ${i.difficulty === 'Easy' ? 'ok' : i.difficulty === 'Medium' ? 'warn' : 'bad'}`}>{i.difficulty} · ~{i.days}d</span></div>
              <p className="small">{i.pitch}</p><p className="small muted"><b style={{ color: 'var(--a1)' }}>Why it helps:</b> {i.why}</p>
              <div className="row wrap" style={{ gap: 6 }}>{i.tech_stack.map((t) => <span key={t} className="chip tiny">{t}</span>)}</div>
              <ul className="small muted" style={{ paddingLeft: 18, margin: 0 }}>{i.features.map((f) => <li key={f}>{f}</li>)}</ul>
              <button className="btn primary sm" style={{ alignSelf: 'flex-start' }} onClick={() => addIdea.mutate(i)} disabled={addIdea.isPending}><Plus size={14} /> Add to my projects</button>
            </div></Tilt>))}</div>
          {ideas.data?.template && <p className="tiny faint">Template ideas shown. Add NVIDIA_API_KEY to the backend for personalised AI ideas.</p>}
        </div>
      )}

      <ProjectModal key={editing === 'new' ? 'new' : editing?.id ?? 'none'} target={editing} seed={seed} onClose={() => setEditing(null)} onSaved={refresh} />
    </div>
  );
}

function ProjectModal({ target, seed, onClose, onSaved }: { target: Project | 'new' | null; seed: Draft; onClose: () => void; onSaved: () => void }) {
  const isNew = target === 'new';
  const existing = target && target !== 'new' ? target : null;
  const [d, setD] = useState<Draft>(existing ?? seed);
  const [tech, setTech] = useState('');
  const [hl, setHl] = useState('');
  const [files, setFiles] = useState<ProjectFile[]>(existing?.files ?? []);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { setD(existing ?? seed); setFiles(existing?.files ?? []); }, [target]); // eslint-disable-line react-hooks/exhaustive-deps

  const addTech = () => { const t = tech.trim(); if (t && !d.tech_stack.includes(t)) setD({ ...d, tech_stack: [...d.tech_stack, t] }); setTech(''); };
  const addHl = () => { const t = hl.trim(); if (t) setD({ ...d, highlights: [...d.highlights, t] }); setHl(''); };

  async function save() {
    if (!d.title.trim()) { toast.error('Give the project a title.'); return; }
    setBusy(true);
    try {
      if (existing) await api(`/devxp/projects/${existing.id}`, { method: 'PUT', body: d });
      else await api('/devxp/projects', { method: 'POST', body: d });
      toast.success('Saved'); onSaved(); onClose();
    } catch (e) { err(e); } finally { setBusy(false); }
  }
  async function remove() {
    if (!existing || !confirm(`Delete "${existing.title}" and its files?`)) return;
    try { await api(`/devxp/projects/${existing.id}`, { method: 'DELETE' }); onSaved(); onClose(); } catch (e) { err(e); }
  }
  async function aiBullets() {
    if (!existing) { toast('Save the project first, then generate bullets.'); return; }
    setBusy(true);
    try { const r = await api<{ bullets: string[] }>(`/devxp/projects/${existing.id}/ai-bullets`, { method: 'POST' }); setD({ ...d, highlights: [...d.highlights, ...r.bullets.filter((b) => !d.highlights.includes(b))] }); toast.success('Bullets added. Review and save.'); }
    catch (e) { err(e); } finally { setBusy(false); }
  }
  async function upload(list: FileList | File[]) {
    if (!existing || !list.length) return;
    const form = new FormData();
    Array.from(list).forEach((f) => form.append('files', f));
    setBusy(true);
    try { const r = await api<ProjectFile[]>(`/devxp/projects/${existing.id}/files`, { method: 'POST', form }); setFiles((f) => [...f, ...r]); onSaved(); toast.success(`${r.length} file(s) uploaded`); }
    catch (e) { err(e); } finally { setBusy(false); }
  }
  async function download(f: ProjectFile) {
    try { const blob = await apiBlob(`/devxp/projects/${existing!.id}/files/${f.id}`); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = f.filename; a.click(); URL.revokeObjectURL(url); }
    catch (e) { err(e); }
  }
  async function delFile(f: ProjectFile) {
    try { await api(`/devxp/projects/${existing!.id}/files/${f.id}`, { method: 'DELETE' }); setFiles((x) => x.filter((y) => y.id !== f.id)); onSaved(); } catch (e) { err(e); }
  }

  return (
    <Modal open={!!target} onClose={onClose} title={isNew ? 'New project' : 'Edit project'}>
      <div className="col" style={{ gap: 4 }}>
        <label className="field">Title<input className="input" value={d.title} maxLength={200} onChange={(e) => setD({ ...d, title: e.target.value })} placeholder="e.g. DEV/XP — developer growth workspace" /></label>
        <label className="field">Description<textarea className="textarea" value={d.description} maxLength={3000} onChange={(e) => setD({ ...d, description: e.target.value })} placeholder="What does it do, who is it for, what did you build?" /></label>
        <div className="grid g2">
          <label className="field">GitHub repo URL<input className="input" value={d.repo_url ?? ''} onChange={(e) => setD({ ...d, repo_url: e.target.value })} placeholder="github.com/you/project" /></label>
          <label className="field">Live demo URL<input className="input" value={d.live_url ?? ''} onChange={(e) => setD({ ...d, live_url: e.target.value })} placeholder="https://…" /></label>
        </div>
        <label className="field">Status<select className="select" value={d.status} onChange={(e) => setD({ ...d, status: e.target.value as Draft['status'] })}><option value="idea">Idea</option><option value="in_progress">In progress</option><option value="completed">Completed</option></select></label>
        <div className="small muted" style={{ fontWeight: 600 }}>Tech stack</div>
        <div className="row wrap" style={{ gap: 6 }}>{d.tech_stack.map((t) => <span key={t} className="chip on">{t}<button style={{ background: 'none', border: 0, padding: 0, display: 'grid' }} onClick={() => setD({ ...d, tech_stack: d.tech_stack.filter((x) => x !== t) })} aria-label={`Remove ${t}`}><X size={12} /></button></span>)}</div>
        <div className="row"><input className="input" value={tech} onChange={(e) => setTech(e.target.value)} placeholder="Add a technology" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTech(); } }} /><button className="btn" onClick={addTech}>Add</button></div>

        <div className="row between" style={{ marginTop: 12 }}><div className="small muted" style={{ fontWeight: 600 }}>Resume highlights</div>
          <button className="btn sm" onClick={aiBullets} disabled={busy}><Sparkles size={14} /> AI bullets</button></div>
        {d.highlights.map((h, i) => <div key={i} className="row"><input className="input" value={h} onChange={(e) => setD({ ...d, highlights: d.highlights.map((x, j) => (j === i ? e.target.value : x)) })} /><button className="iconbtn" onClick={() => setD({ ...d, highlights: d.highlights.filter((_, j) => j !== i) })} aria-label="Remove highlight"><X size={15} /></button></div>)}
        <div className="row"><input className="input" value={hl} onChange={(e) => setHl(e.target.value)} placeholder="e.g. Built a roadmap generator serving 13-week plans in under 2 minutes" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addHl(); } }} /><button className="btn" onClick={addHl}>Add</button></div>

        <div className="small muted" style={{ fontWeight: 600, marginTop: 12 }}>Project files</div>
        {!existing ? <p className="tiny faint">Save the project first, then you can attach files (PDF, images, zip, docs, up to 10 MB each, 10 per project).</p> : <>
          <div className={`drop ${drag ? 'on' : ''}`} onClick={() => input.current?.click()} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}>
            <Upload size={22} style={{ margin: '0 auto 6px' }} /><div className="small">Drop files here or click to browse</div>
            <input ref={input} type="file" multiple hidden onChange={(e) => { if (e.target.files) upload(e.target.files); e.target.value = ''; }} />
          </div>
          <div className="col" style={{ gap: 8 }}>{files.map((f) => (
            <div key={f.id} className="filerow"><div className="filethumb">{f.content_type.startsWith('image/') ? <ImageIcon size={18} /> : <FileText size={18} />}</div>
              <div style={{ flex: 1, minWidth: 0 }}><div className="small" style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.filename}</div><div className="tiny faint">{fmtSize(f.size)}</div></div>
              <button className="iconbtn" onClick={() => download(f)} aria-label="Download"><Download size={15} /></button>
              <button className="iconbtn" onClick={() => delFile(f)} aria-label="Delete file"><Trash2 size={15} /></button></div>))}</div>
        </>}

        <div className="row between" style={{ marginTop: 18 }}>
          {existing ? <button className="btn danger" onClick={remove}><Trash2 size={15} /> Delete</button> : <span />}
          <div className="row"><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save} disabled={busy}>{busy ? <Spinner /> : 'Save project'}</button></div>
        </div>
      </div>
    </Modal>
  );
}
