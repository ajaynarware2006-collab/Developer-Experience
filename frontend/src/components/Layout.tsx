import { useState } from 'react';
import { NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { Bell, Briefcase, LayoutDashboard, LogOut, Menu, Moon, Plug, Sun, Target, User as UserIcon } from 'lucide-react';
import { useAuth } from '../auth';
import { DataProvider, useData } from '../data';
import { Skeleton, initials } from './ui';

function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('devxp_theme', next);
}

function Shell() {
  const { user, logout } = useAuth();
  const { data, loading, error } = useData();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const unread = data?.notifications_unread ?? 0;
  const links = [
    { to: '/app/dashboard', label: 'Overview', icon: <LayoutDashboard size={18} /> },
    { to: '/app/roadmap', label: 'My roadmap', icon: <Target size={18} /> },
    { to: '/app/integrations', label: 'Integrations', icon: <Plug size={18} /> },
    { to: '/app/jobs', label: 'Jobs', icon: <Briefcase size={18} /> },
    { to: '/app/notifications', label: 'Notifications', icon: <Bell size={18} />, count: unread },
    { to: '/app/profile', label: 'Profile', icon: <UserIcon size={18} /> },
  ];
  // new users must finish onboarding first
  if (!loading && data && !data.profile) return <Navigate to="/onboarding" replace />;
  const avatar = user?.github_avatar_url || user?.google_avatar_url;
  return (
    <div className="layout">
      <aside className={`sidebar ${open ? 'open' : ''}`} onClick={() => setOpen(false)}>
        <div className="logo" style={{ padding: '6px 10px 18px' }}><b>XP</b> DEV/XP</div>
        {links.map((l) => (
          <NavLink key={l.to} to={l.to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            {l.icon}{l.label}{!!l.count && <span className="count">{l.count}</span>}
          </NavLink>
        ))}
        <div style={{ flex: 1 }} />
        <button className="nav-link" style={{ background: 'none', border: 0, textAlign: 'left' }} onClick={() => { logout(); nav('/login'); }}><LogOut size={18} />Log out</button>
      </aside>
      <div>
        <header className="topbar">
          <button className="iconbtn mobile-only" onClick={() => setOpen(true)} aria-label="Menu"><Menu size={18} /></button>
          <div className="muted small">Hi, <b style={{ color: 'var(--text)' }}>{user?.name.split(' ')[0]}</b></div>
          <div className="row">
            <button className="iconbtn" onClick={toggleTheme} aria-label="Toggle theme"><Sun size={17} className="faint" /></button>
            <button className="iconbtn" onClick={() => nav('/app/notifications')} aria-label="Notifications"><Bell size={17} />{unread > 0 && <span className="pip">{unread}</span>}</button>
            {avatar ? <img className="avatar" src={avatar} alt="" referrerPolicy="no-referrer" /> : <div className="avatar">{initials(user?.name)}</div>}
          </div>
        </header>
        <main className="page">
          {loading ? <div className="grid g3"><Skeleton /><Skeleton /><Skeleton /></div> : error && !data ? <div className="err">{error}</div> : <Outlet />}
        </main>
      </div>
    </div>
  );
}

export function AppLayout() {
  const { user, ready } = useAuth();
  if (!ready) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <DataProvider><Shell /></DataProvider>;
}
export { Moon };
