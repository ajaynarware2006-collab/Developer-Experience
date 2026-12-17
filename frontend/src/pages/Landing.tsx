import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Bell, Brain, Code2, FileText, FolderGit2, GitBranch, Moon, Sun, Target, Bot, Rocket } from 'lucide-react';
import { Pendulum } from '../components/Pendulum';
import { ChatWidget } from '../components/Chat';
import { Tilt } from '../components/Tilt';
import { useTheme } from '../components/theme';

const FEATURES = [
  { icon: <Brain size={22} />, title: 'AI roadmap, week by week', text: 'Goal, level and time in. A plan with weekly themes and topics for every single day out.' },
  { icon: <GitBranch size={22} />, title: 'GitHub tracking', text: 'Repos, last commit, streak, languages and whether you committed today.' },
  { icon: <Code2 size={22} />, title: 'LeetCode coach', text: 'Solved count, daily challenge, weak topics and fresh problems every day.' },
  { icon: <FolderGit2 size={22} />, title: 'Projects & files', text: 'Add projects, attach files, import from GitHub and get AI ideas that impress recruiters.' },
  { icon: <FileText size={22} />, title: 'ATS-ready resume', text: 'Live preview, explainable ATS score, job-description keyword match, one-click PDF.' },
  { icon: <Bot size={22} />, title: 'Assistant that knows you', text: 'Ask about DEV/XP, your roadmap, interviews or your next project.' },
  { icon: <Target size={22} />, title: 'LinkedIn growth', text: 'Profile strength, skills to add and post ideas from your own data.' },
  { icon: <Bell size={22} />, title: 'Smart reminders', text: 'A nudge when you skip a commit, a problem or go quiet for a week.' },
  { icon: <Rocket size={22} />, title: 'Job & internship picks', text: 'Roles matched to your goal with one-click filtered searches.' },
];
const reveal = { initial: { opacity: 0, y: 28 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: '-60px' }, transition: { duration: 0.6 } };

export default function Landing() {
  const { theme, toggle } = useTheme();
  const dark = theme === 'dark';
  return (
    <div className="lp">
      <header className="lp-nav">
        <a href="#top" className="logo" style={{ fontSize: 16 }}><b style={{ width: 28, height: 28, fontSize: 11, borderRadius: 9 }}>XP</b> DEV/XP</a>
        <nav className="links" aria-label="Sections"><a href="#about">About</a><a href="#features">Features</a><a href="#how">How it works</a></nav>
        <div style={{ justifySelf: 'end' }}><button className="iconbtn" onClick={toggle} aria-label="Toggle theme">{dark ? <Sun size={17} /> : <Moon size={17} />}</button></div>
        <span className="lp-pivot" aria-hidden />
      </header>

      <div id="top">
        <div className="lp-stage-wrap" style={{ position: 'relative' }}>
          <Pendulum pivotY={64} />
          <h1 className="sr-only">DEV/XP: build the developer you plan to be</h1>
          <div className="lp-bottom">
            <span className="muted small">Already have an account?</span>
            <Link to="/login" className="btn">Log in</Link>
            <Link to="/signup" className="btn primary">Create account <ArrowRight size={16} /></Link>
          </div>
        </div>
      </div>

      <section id="about" className="lp-section">
        <motion.div {...reveal}>
          <div className="kicker">About</div>
          <h2>One workspace between <span className="grad-text">"I want to"</span> and <span className="grad-text">"I did".</span></h2>
          <p className="lead">DEV/XP turns your learning goal into a daily plan, then keeps you honest with real data from GitHub, LeetCode and LinkedIn. Projects, resume and an assistant live in the same place, so every hour you spend shows up as proof.</p>
          <div className="glass dev-card">
            <div className="avatar" style={{ width: 56, height: 56, borderRadius: 18, fontSize: 20 }}>A</div>
            <div><b>Built by Ajay</b><p className="muted small">B.Tech CSE (AI/ML) student at IPS Academy, Indore. DEV/XP exists because "finish rate over learning rate" is a better way to grow. <a className="grad-text" style={{ fontWeight: 700 }} href="https://github.com/ajaynarware2006-collab" target="_blank" rel="noreferrer">GitHub →</a></p></div>
          </div>
        </motion.div>
      </section>

      <section id="features" className="lp-section">
        <motion.div {...reveal}><div className="kicker">Features</div><h2>Everything a growing developer needs.</h2></motion.div>
        <div className="grid g3" style={{ marginTop: 26 }}>
          {FEATURES.map((f, i) => (
            <motion.div key={f.title} {...reveal} transition={{ duration: 0.5, delay: (i % 3) * 0.08 }}>
              <Tilt className="glass" max={5}><div style={{ padding: 22 }}>
                <div style={{ width: 44, height: 44, borderRadius: 13, display: 'grid', placeItems: 'center', background: 'var(--grad)', color: 'var(--ink)', marginBottom: 14 }}>{f.icon}</div>
                <h3 style={{ marginBottom: 6 }}>{f.title}</h3><p className="muted small">{f.text}</p></div></Tilt>
            </motion.div>
          ))}
        </div>
      </section>

      <section id="how" className="lp-section">
        <motion.div {...reveal}><div className="kicker">How it works</div><h2>Three steps. Then repeat daily.</h2></motion.div>
        <div className="grid g3 steps" style={{ marginTop: 34 }}>
          {[['Tell us your goal', 'Goal, level, timeline, daily time and the skills you already have.'], ['Get your plan', 'A week-wise, day-wise roadmap, plus project ideas and a resume that grows with you.'], ['Stay consistent', 'Connect your accounts, tick tasks, and get nudged exactly when you slip.']].map(([t, d], i) => (
            <motion.div key={t} className="glass step" {...reveal} transition={{ duration: 0.5, delay: i * 0.1 }}><h3 style={{ marginTop: 8 }}>{t}</h3><p className="muted small" style={{ marginTop: 6 }}>{d}</p></motion.div>
          ))}
        </div>
        <motion.div {...reveal} className="glass" style={{ marginTop: 50, padding: 36, textAlign: 'center' }}>
          <h2 style={{ fontSize: 30 }}>Ready to be different?</h2>
          <p className="muted" style={{ margin: '8px 0 20px' }}>Your first roadmap takes about two minutes.</p>
          <Link to="/signup" className="btn primary" style={{ padding: '13px 24px' }}>Create your account <ArrowRight size={16} /></Link>
        </motion.div>
      </section>
      <footer className="muted small" style={{ textAlign: 'center', padding: '50px 0 40px' }}>© {new Date().getFullYear()} DEV/XP · finish rate over learning rate.</footer>
      <ChatWidget mode="public" />
    </div>
  );
}
