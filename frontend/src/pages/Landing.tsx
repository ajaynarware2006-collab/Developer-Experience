import { Link } from 'react-router-dom';
import { ArrowRight, Bell, Brain, Code2, GitBranch, Rocket, Sparkles, Target } from 'lucide-react';
import { Scene3D } from '../components/Scene3D';
import { Tilt } from '../components/Tilt';

const features = [
  { icon: <Brain size={22} />, title: 'AI roadmap, week by week', text: 'Tell us your goal, level and time. Get a plan with weekly themes and topics for every single day.' },
  { icon: <GitBranch size={22} />, title: 'GitHub tracking', text: 'Repos, last commit, streak, languages, and whether you committed today.' },
  { icon: <Code2 size={22} />, title: 'LeetCode coach', text: 'Solved count, daily challenge, weak topics and a fresh set of problems each day.' },
  { icon: <Target size={22} />, title: 'LinkedIn growth', text: 'Profile strength, skills to add, post ideas and activity tracking from your own data.' },
  { icon: <Bell size={22} />, title: 'Smart reminders', text: 'Nudges when you skip a commit, a problem, or go quiet on LinkedIn for a week.' },
  { icon: <Rocket size={22} />, title: 'Job & internship picks', text: 'Role suggestions matched to your goal with one-click search links.' },
];

export default function Landing() {
  return (
    <div className="shell">
      <nav className="nav">
        <span className="logo"><b>XP</b> DEV/XP</span>
        <div className="row"><Link className="btn ghost" to="/login">Log in</Link><Link className="btn primary" to="/signup">Get started</Link></div>
      </nav>
      <section className="hero">
        <div>
          <div className="eyebrow"><span className="dot" /> YOUR DEVELOPER GROWTH WORKSPACE</div>
          <h1>Become the developer you <span className="grad-text">plan to be.</span></h1>
          <p className="lead">DEV/XP builds an AI roadmap around your goal, then keeps you honest with GitHub, LeetCode and LinkedIn tracking and reminders that actually matter.</p>
          <div className="row wrap">
            <Link className="btn primary" to="/signup" style={{ padding: '13px 22px' }}>Build my roadmap <ArrowRight size={16} /></Link>
            <Link className="btn" to="/login" style={{ padding: '13px 22px' }}><Sparkles size={16} /> I have an account</Link>
          </div>
        </div>
        <Scene3D />
      </section>
      <h2 className="section-title">Everything in one place</h2>
      <p className="muted" style={{ textAlign: 'center', marginBottom: 30 }}>Plan it. Do it. See proof of it.</p>
      <div className="grid g3">
        {features.map((f) => (
          <Tilt key={f.title} className="glass feature"><div className="ico lift">{f.icon}</div><h3>{f.title}</h3><p>{f.text}</p></Tilt>
        ))}
      </div>
      <h2 className="section-title">How it works</h2>
      <div className="grid g3 steps" style={{ marginTop: 30 }}>
        {[['Answer a few questions', 'Goal, level, timeline, daily time and current skills.'], ['Get your plan', 'A week-wise, day-wise roadmap generated for you.'], ['Stay consistent', 'Connect your accounts, tick tasks, and get nudged when you slip.']].map(([t, d]) => (
          <div key={t} className="glass step"><h3 style={{ marginTop: 8 }}>{t}</h3><p className="muted small" style={{ marginTop: 6 }}>{d}</p></div>
        ))}
      </div>
      <footer className="muted small" style={{ textAlign: 'center', padding: '60px 0 30px' }}>© {new Date().getFullYear()} DEV/XP — finish rate over learning rate.</footer>
    </div>
  );
}
