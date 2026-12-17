import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { API_URL, ApiError, api } from '../api';
import { useAuth } from '../auth';
import { GithubIcon, GoogleIcon } from '../components/Brand';
import { Scene3D } from '../components/Scene3D';
import { Spinner } from '../components/ui';
import type { User } from '../types';

const PENDING = 'devxp_pending';
type Pending = { email: string; autosend?: boolean };

function AuthFrame({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="auth">
      <div className="auth-art">
        <Link to="/" className="logo"><b>XP</b> DEV/XP</Link>
        <Scene3D />
        <div><h2 style={{ fontSize: 30, letterSpacing: '-.02em' }}>Plan it. Ship it. <span className="grad-text">Level up.</span></h2><p className="muted" style={{ marginTop: 8 }}>Your AI roadmap and your GitHub, LeetCode and LinkedIn progress in one place.</p></div>
      </div>
      <div className="auth-form">
        <div className="glass auth-card">
          <Link to="/" className="logo" style={{ marginBottom: 20, display: 'none' }}><b>XP</b> DEV/XP</Link>
          <h2>{title}</h2>
          <p className="muted small" style={{ marginBottom: 6 }}>{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  );
}

function OAuthButtons() {
  return (
    <>
      <div className="oauth">
        <a className="btn" href={`${API_URL}/devxp/auth/github`}><GithubIcon /> GitHub</a>
        <a className="btn" href={`${API_URL}/devxp/auth/google`}><GoogleIcon /> Google</a>
      </div>
      <div className="divider">or with email</div>
    </>
  );
}

export function Login() {
  const nav = useNavigate();
  const { login } = useAuth();
  const [params] = useSearchParams();
  const [email, setEmail] = useState(params.get('email') || '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(params.get('error') || (params.get('expired') ? 'Your session expired. Please log in again.' : ''));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const res = await api<User & { access_token: string }>('/devxp/authenticate_user', { method: 'POST', body: { email, password }, auth: false });
      await login(res.access_token);
      nav('/app/dashboard', { replace: true });
    } catch (err) {
      const e2 = err as ApiError;
      const d = e2.detail as { code?: string; user_id?: number; email?: string } | undefined;
      if (e2.status === 403 && d?.code === 'EMAIL_NOT_VERIFIED') {
        sessionStorage.setItem(PENDING, JSON.stringify({ email: d.email ?? email, autosend: true } satisfies Pending));
        nav('/verify');
      } else setError(e2.message);
    } finally { setBusy(false); }
  }
  return (
    <AuthFrame title="Welcome back" subtitle="Log in to continue your roadmap.">
      {params.get('verified') && <div className="okmsg" style={{ margin: '12px 0' }}>Email verified. You can log in now.</div>}
      <OAuthButtons />
      <form onSubmit={submit}>
        <label className="field">Email<input className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></label>
        <label className="field">Password<input className="input" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" /></label>
        {error && <div className="err" style={{ marginBottom: 14 }}>{error}</div>}
        <button className="btn primary block" disabled={busy}>{busy ? <Spinner /> : <>Log in <ArrowRight size={16} /></>}</button>
      </form>
      <p className="muted small" style={{ marginTop: 18, textAlign: 'center' }}>New here? <Link to="/signup" className="grad-text" style={{ fontWeight: 700 }}>Create an account</Link></p>
    </AuthFrame>
  );
}

export function Signup() {
  const nav = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const r = await api<{ email: string }>('/devxp/signup', { method: 'POST', body: form, auth: false });
      // nothing is saved yet: the account is created only after the emailed code is verified
      sessionStorage.setItem(PENDING, JSON.stringify({ email: r.email } satisfies Pending));
      nav('/verify');
    } catch (err) { setError((err as ApiError).message); } finally { setBusy(false); }
  }
  return (
    <AuthFrame title="Create your account" subtitle="Takes a minute. Your roadmap is next.">
      <OAuthButtons />
      <form onSubmit={submit}>
        <label className="field">Full name<input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ajay Narware" /></label>
        <label className="field">Email<input className="input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" /></label>
        <label className="field">Password<input className="input" type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="At least 8 characters" /></label>
        {error && <div className="err" style={{ marginBottom: 14 }}>{error}</div>}
        <button className="btn primary block" disabled={busy}>{busy ? <Spinner /> : <>Create account <ArrowRight size={16} /></>}</button>
      </form>
      <p className="muted small" style={{ marginTop: 18, textAlign: 'center' }}>Already have an account? <Link to="/login" className="grad-text" style={{ fontWeight: 700 }}>Log in</Link></p>
    </AuthFrame>
  );
}

export function Verify() {
  const nav = useNavigate();
  const { login } = useAuth();
  const loc = useLocation();
  const pending: Pending | null = (() => { try { return JSON.parse(sessionStorage.getItem(PENDING) || 'null'); } catch { return null; } })();
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''));
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const sent = useRef(false);

  async function send() {
    if (!pending) return;
    setError(''); setNotice('');
    try {
      await api('/devxp/sendcode', { method: 'POST', body: { email: pending.email }, auth: false });
      setNotice(`We sent a 6-digit code to ${pending.email}.`);
      setCooldown(45);
    } catch (err) {
      const e2 = err as ApiError;
      if (e2.status === 429) { setNotice('A code was sent a moment ago. Enter it below, or wait to resend.'); setCooldown(45); } else setError(e2.message);
    }
  }
  useEffect(() => {
    if (pending?.autosend && !sent.current) { sent.current = true; send(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loc.key]);
  useEffect(() => { if (cooldown <= 0) return; const t = setTimeout(() => setCooldown(cooldown - 1), 1000); return () => clearTimeout(t); }, [cooldown]);

  if (!pending) return <AuthFrame title="Nothing to verify" subtitle="Start by signing up or logging in."><Link className="btn primary block" to="/signup" style={{ marginTop: 16 }}>Go to sign up</Link></AuthFrame>;

  const set = (i: number, v: string) => {
    const d = v.replace(/\D/g, '').slice(-1);
    const next = [...digits]; next[i] = d; setDigits(next);
    if (d && i < 5) refs.current[i + 1]?.focus();
  };
  const paste = (e: React.ClipboardEvent) => {
    const t = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (t.length) { e.preventDefault(); setDigits(Array.from({ length: 6 }, (_, i) => t[i] || '')); refs.current[Math.min(t.length, 5)]?.focus(); }
  };
  async function submit(e: FormEvent) {
    e.preventDefault();
    const code = digits.join('');
    if (code.length < 6) { setError('Enter all 6 digits.'); return; }
    setBusy(true); setError('');
    try {
      const r = await api<{ success: boolean; message: string; access_token?: string }>('/devxp/verifycode', { method: 'POST', body: { email: pending!.email, code_entered: code }, auth: false });
      if (!r.success) { setError(r.message); return; }
      sessionStorage.removeItem(PENDING);
      if (r.access_token) { await login(r.access_token); nav('/onboarding', { replace: true }); } // account now exists: sign straight in
      else nav(`/login?verified=1&email=${encodeURIComponent(pending!.email)}`);
    } catch (err) { setError((err as ApiError).message); } finally { setBusy(false); }
  }
  return (
    <AuthFrame title="Verify your email" subtitle="Enter the 6-digit code we emailed you (valid for 10 minutes). Your account is created only after it is verified.">
      <form onSubmit={submit}>
        <div className="otp" onPaste={paste}>
          {digits.map((d, i) => (
            <input key={i} ref={(el) => { refs.current[i] = el; }} className="input" inputMode="numeric" maxLength={1} value={d} aria-label={`Digit ${i + 1}`}
              onChange={(e) => set(i, e.target.value)} onKeyDown={(e) => { if (e.key === 'Backspace' && !digits[i] && i > 0) refs.current[i - 1]?.focus(); }} />
          ))}
        </div>
        {notice && <div className="okmsg" style={{ marginBottom: 12 }}>{notice}</div>}
        {error && <div className="err" style={{ marginBottom: 12 }}>{error}</div>}
        <button className="btn primary block" disabled={busy}>{busy ? <Spinner /> : 'Verify email'}</button>
      </form>
      <button className="btn ghost block" style={{ marginTop: 10 }} disabled={cooldown > 0} onClick={send}>{cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}</button>
    </AuthFrame>
  );
}

export function AuthCallback() {
  const nav = useNavigate();
  const { login } = useAuth();
  const started = useRef(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = new URLSearchParams(window.location.hash.slice(1)).get('token');
    window.history.replaceState(null, '', window.location.pathname); // keep the token out of history
    if (!token) { nav('/login?error=' + encodeURIComponent('Login did not complete. Please try again.'), { replace: true }); return; }
    login(token).then(() => nav('/app/dashboard', { replace: true })).catch((e: ApiError) => setError(e.message));
  }, [login, nav]);
  return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>{error ? <div className="err">{error}</div> : <div className="row"><Spinner /> Signing you in…</div>}</div>;
}
