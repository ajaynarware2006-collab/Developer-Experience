import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { AnimatePresence, motion } from 'motion/react';
import { Bot, MessageCircle, Send, Sparkles, Trash2, X } from 'lucide-react';
import { api } from '../api';
import type { ChatMsg } from '../types';

const STARTERS_APP = ['What can DEV/XP do?', 'Who built DEV/XP?', 'How is my roadmap generated?', 'How do I improve my ATS score?', 'Suggest a project for my goal'];
const STARTERS_PUBLIC = ['What is DEV/XP?', 'Who built DEV/XP?', 'What tech does it use?', 'How does the AI roadmap work?'];

export function ChatPanel({ mode, className = '' }: { mode: 'app' | 'public'; className?: string }) {
  const key = `devxp_chat_${mode}`;
  const [msgs, setMsgs] = useState<ChatMsg[]>(() => { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; } });
  const [input, setInput] = useState('');
  const end = useRef<HTMLDivElement>(null);

  const send = useMutation({
    mutationFn: (history: ChatMsg[]) => api<{ reply: string; source: string }>(mode === 'app' ? '/devxp/chat' : '/devxp/chat/public', { method: 'POST', body: { messages: history }, auth: mode === 'app' }),
    onSuccess: (r) => setMsgs((m) => [...m, { role: 'assistant', content: r.reply }]),
    onError: (e: Error) => setMsgs((m) => [...m, { role: 'assistant', content: `⚠️ ${e.message}` }]),
  });

  useEffect(() => { localStorage.setItem(key, JSON.stringify(msgs.slice(-30))); end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, send.isPending, key]);

  const ask = (text: string) => {
    const t = text.trim();
    if (!t || send.isPending) return;
    const next: ChatMsg[] = [...msgs, { role: 'user', content: t }];
    setMsgs(next); setInput('');
    send.mutate(next.filter((m) => !m.content.startsWith('⚠️')).slice(-12));
  };

  return (
    <div className={`flex flex-col min-h-0 ${className}`} style={{ flex: 1 }}>
      <div className="chat-body">
        {!msgs.length && (
          <div className="m-auto text-center max-w-xs">
            <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl" style={{ background: 'var(--grad)', color: 'var(--ink)' }}><Sparkles size={26} /></div>
            <h3>Hi! I'm the DEV/XP assistant.</h3>
            <p className="muted small mt-1">Ask me about DEV/XP, its developer, or your learning path.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">{(mode === 'app' ? STARTERS_APP : STARTERS_PUBLIC).map((s) => <button key={s} className="chip" onClick={() => ask(s)}>{s}</button>)}</div>
          </div>
        )}
        {msgs.map((m, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`msg ${m.role === 'user' ? 'user' : 'bot'}`}>
            {m.role === 'user' ? m.content : <div className="md"><ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown></div>}
          </motion.div>
        ))}
        {send.isPending && <div className="msg bot typing"><i /><i /><i /></div>}
        <div ref={end} />
      </div>
      <form className="chat-input" onSubmit={(e) => { e.preventDefault(); ask(input); }}>
        <input className="input" placeholder="Ask anything…" value={input} maxLength={1000} onChange={(e) => setInput(e.target.value)} aria-label="Message" />
        <button className="btn primary" disabled={!input.trim() || send.isPending} aria-label="Send"><Send size={16} /></button>
        {!!msgs.length && <button type="button" className="btn ghost" onClick={() => setMsgs([])} aria-label="Clear chat" title="Clear chat"><Trash2 size={16} /></button>}
      </form>
    </div>
  );
}

export function ChatWidget({ mode }: { mode: 'app' | 'public' }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div className="chat-panel glass" initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 24, scale: 0.96 }} transition={{ type: 'spring', stiffness: 320, damping: 28 }}>
            <div className="chat-head"><Bot size={20} style={{ color: 'var(--a1)' }} /><div style={{ flex: 1 }}><b>DEV/XP Assistant</b><div className="tiny faint">Knows DEV/XP and its developer</div></div>
              <button className="iconbtn" style={{ width: 32, height: 32 }} onClick={() => setOpen(false)} aria-label="Close"><X size={16} /></button></div>
            <ChatPanel mode={mode} />
          </motion.div>
        )}
      </AnimatePresence>
      <button className="chat-fab" onClick={() => setOpen((o) => !o)} aria-label={open ? 'Close assistant' : 'Open assistant'}>{open ? <X size={24} /> : <MessageCircle size={26} />}</button>
    </>
  );
}
