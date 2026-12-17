import { useState } from 'react';
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, Bot, Briefcase, ChevronsLeft, ChevronsRight, FileText, FolderGit2, LayoutDashboard, LogOut, Menu, Moon, Plug, Sun, Target, User as UserIcon } from 'lucide-react';
import { useAuth } from '../auth';
import { useData, useReminderCheck } from '../data';
import { ChatWidget } from './Chat';
import { useTheme } from './theme';
import { Skeleton, initials } from './ui';

const GROUPS = [
  { label: 'Workspace', items: [
    { to: '/app/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/app/roadmap', label: 'My roadmap', icon: Target },
    { to: '/app/projects', label: 'Projects', icon: FolderGit2 },
  ] },
  { label: 'Career', items: [
    { to: '/app/resume', label: 'Resume builder', icon: FileText },
    { to: '/app/jobs', label: 'Jobs', icon: Briefcase },
    { to: '/app/integrations', label: 'Integrations', icon: Plug },
  ] },
  { label: 'Assist', items: [
    { to: '/app/assistant', label: 'Assistant', icon: Bot },
    { to: '/app/notifications', label: 'Notifications', icon: Bell, badge: true },
    { to: '/app/profile', label: 'Profile', icon: UserIcon },
  ] },
];

function Shell() {
  const { user, logout } = useAuth();
  const { data, loading, error } = useData();
  const { theme, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('devxp_sb') === '1');
  const nav = useNavigate();
  const loc = useLocation();
  useReminderCheck();
  const unread = data?.notifications_unread ?? 0;
  if (!loading && data && !data.profile) return <Navigate to="/onboarding" replace />;
  const avatar = user?.github_avatar_url || user?.google_avatar_url;
  const setCol = (v: boolean) => { setCollapsed(v); localStorage.setItem('devxp_sb', v ? '1' : '0'); };

  return (
    <div className={`layout ${collapsed ? 'collapsed' : ''}`}>
      <aside className={`sidebar ${open ? 'open' : ''}`} onClick={() => setOpen(false)}>
        <div className="row between" style={{ padding: '4px 6px 6px' }}>
          <span className="logo"><b>XP</b><span>DEV/XP</span></span>
          <button className="iconbtn" style={{ width: 30, height: 30, borderRadius: 9 }} onClick={(e) => { e.stopPropagation(); setCol(!collapsed); }} aria-label="Collapse sidebar">{collapsed ? <ChevronsRight size={15} /> : <ChevronsLeft size={15} />}</button>
        </div>
        {GROUPS.map((g) => (
          <div key={g.label}>
            <div className="nav-label">{g.label}</div>
            {g.items.map(({ to, label, icon: Icon, badge }) => (
              <NavLink key={to} to={to} title={label} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                <Icon size={18} /><span className="t">{label}</span>{badge && unread > 0 && <span className="count">{unread}</span>}
              </NavLink>
            ))}
          </div>
        ))}
        <div className="user-card">
          {avatar ? <img className="avatar" src={avatar} alt="" referrerPolicy="no-referrer" style={{ width: 36, height: 36 }} /> : <div className="avatar" style={{ width: 36, height: 36 }}>{initials(user?.name)}</div>}
          <div className="meta"><b>{user?.name}</b><span className="tiny faint" style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{data?.profile?.career_goal}</span></div>
          <button className="iconbtn" style={{ width: 32, height: 32, borderRadius: 10 }} title="Log out" aria-label="Log out" onClick={(e) => { e.stopPropagation(); logout(); nav('/login'); }}><LogOut size={15} /></button>
        </div>
      </aside>
      <div style={{ minWidth: 0 }}>
        <header className="topbar">
          <button className="iconbtn mobile-only" onClick={() => setOpen(true)} aria-label="Menu"><Menu size={18} /></button>
          <div className="muted small">Hi, <b style={{ color: 'var(--text)' }}>{user?.name.split(' ')[0]}</b></div>
          <div className="row">
            <button className="iconbtn" onClick={toggle} aria-label="Toggle theme">{theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}</button>
            <button className="iconbtn" onClick={() => nav('/app/notifications')} aria-label="Notifications"><Bell size={17} />{unread > 0 && <span className="pip">{unread}</span>}</button>
          </div>
        </header>
        <main className="page">
          {loading ? <div className="grid g3"><Skeleton /><Skeleton /><Skeleton /></div> : error && !data ? <div className="err">{error}</div> : (
            <AnimatePresence mode="wait">
              <motion.div key={loc.pathname} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }}><Outlet /></motion.div>
            </AnimatePresence>
          )}
        </main>
      </div>
      {loc.pathname !== '/app/assistant' && <ChatWidget mode="app" />}
    </div>
  );
}

export function AppLayout() {
  const { user, ready } = useAuth();
  if (!ready) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Shell />;
}
