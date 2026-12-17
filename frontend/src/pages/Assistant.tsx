import { Bot } from 'lucide-react';
import { ChatPanel } from '../components/Chat';

export default function Assistant() {
  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row"><div className="iconbtn" style={{ background: 'var(--grad)', color: 'var(--ink)', border: 0 }}><Bot size={20} /></div>
        <div><h1 className="page-title">Assistant</h1><p className="muted small">Knows DEV/XP, its developer, and your goal and progress. Hindi / Hinglish works too.</p></div></div>
      <div className="glass assistant-page" style={{ overflow: 'hidden' }}><ChatPanel mode="app" /></div>
    </div>
  );
}
