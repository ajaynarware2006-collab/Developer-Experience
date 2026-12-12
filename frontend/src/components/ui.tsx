import { useEffect, useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import type { CalDay } from '../types';

export const Spinner = () => <span className="spin" />;

export function Ring({ percent, size = 96, stroke = 9, label, sub }: { percent: number; size?: number; stroke?: number; label?: ReactNode; sub?: string }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, off = c * (1 - Math.max(0, Math.min(100, percent)) / 100);
  const id = `g${size}${Math.round(percent)}`;
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: 'none' }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7c6cff" /><stop offset="1" stopColor="#22d3ee" /></linearGradient></defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--heat0)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#${id})`} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={off} style={{ transition: 'stroke-dashoffset .8s ease' }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center', lineHeight: 1.1 }}>
        <div><div style={{ fontWeight: 800, fontSize: size * 0.24 }}>{label ?? `${Math.round(percent)}%`}</div>{sub && <div className="faint tiny">{sub}</div>}</div>
      </div>
    </div>
  );
}

export function ProgressBar({ value, max = 100 }: { value: number; max?: number }) {
  return <div className="bar"><i style={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%` }} /></div>;
}

export function Heatmap({ days, kind = 'gh' }: { days: CalDay[]; kind?: 'gh' | 'lc' }) {
  if (!days.length) return <div className="faint small">No activity data yet.</div>;
  const peak = Math.max(1, ...days.map((d) => d.count));
  const lvl = (n: number) => (n <= 0 ? '' : n >= peak * 0.75 ? 'l4' : n >= peak * 0.5 ? 'l3' : n >= peak * 0.25 ? 'l2' : 'l1');
  const lead = new Date(days[0].date + 'T00:00:00Z').getUTCDay();
  return (
    <div className={`heat ${kind}`} role="img" aria-label="Activity heatmap">
      {Array.from({ length: lead }).map((_, i) => <i key={`p${i}`} style={{ opacity: 0 }} />)}
      {days.map((d) => <i key={d.date} className={lvl(d.count)} title={`${d.date}: ${d.count}`} />)}
    </div>
  );
}

export function Check1({ on, onClick, disabled }: { on: boolean; onClick?: () => void; disabled?: boolean }) {
  return <button className={`check ${on ? 'on' : ''}`} onClick={onClick} disabled={disabled} aria-pressed={on} aria-label={on ? 'Mark as not done' : 'Mark as done'}>{on && <Check size={14} strokeWidth={3} />}</button>;
}

export function Skeleton({ h = 120 }: { h?: number }) { return <div className="skeleton" style={{ height: h }} />; }

export function StatusBadge({ ok, yes, no }: { ok: boolean; yes: string; no: string }) {
  return <span className={`badge ${ok ? 'ok' : 'bad'}`}>{ok ? '✓' : '✕'} {ok ? yes : no}</span>;
}

export function useToast() {
  const [msg, setMsg] = useState('');
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 3200); return () => clearTimeout(t); }, [msg]);
  return { show: setMsg, node: msg ? <div className="toast" role="status">{msg}</div> : null };
}

export const initials = (name?: string) => (name || '?').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
