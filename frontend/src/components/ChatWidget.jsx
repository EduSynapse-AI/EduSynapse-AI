import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { BOT_NAME, BOT_TAGLINE, suggestionsFor } from '../utils/assistant.js';

const MAX_LEN = 500;

/** Renders **bold** and line breaks as React elements (never raw HTML), so an answer can never inject markup. */
function Rich({ text }) {
  return text.split('\n').map((line, i) => (
    <p key={i} className={line.startsWith('- ') || line.startsWith('• ') ? 'pl-3 -indent-3' : ''}>
      {line.split('**').map((part, j) => (j % 2 ? <strong key={j}>{part}</strong> : <span key={j}>{part}</span>))}
    </p>
  ));
}

function Bubble({ m }) {
  const mine = m.role === 'user';
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[88%] space-y-1 rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${mine ? 'rounded-br-md bg-violet text-white' : m.error ? 'rounded-bl-md border border-rose-500/30 bg-rose-500/10 text-rose-100' : 'rounded-bl-md bg-navy-raised text-ink'}`}>
        <Rich text={m.text} />
        {!mine && m.source && <p className="pt-1 text-[10px] text-ink-muted">{m.source === 'gemini' ? 'Written by Gemini from your data' : 'Built-in answer from your data'}</p>}
      </div>
    </div>
  );
}

export default function ChatWidget() {
  const { user } = useAuth();
  const first = user.name.split(' ')[0];
  const intro = { id: 'intro', role: 'assistant', intro: true, text: `Hi ${first}! I'm ${BOT_NAME}, your EduSynapse assistant.\nAsk me about attendance, students, scores, admissions and more. I only use the data you are allowed to see.` };
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([intro]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottom = useRef(null);
  const field = useRef(null);

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages, loading, open]);
  useEffect(() => { if (open) field.current?.focus(); }, [open]);

  const send = async (raw) => {
    const text = (raw ?? input).trim();
    if (!text || loading) return;
    const history = messages.filter((m) => !m.intro && !m.error).slice(-6).map((m) => ({ role: m.role, text: m.text }));
    setMessages((l) => [...l, { id: Date.now(), role: 'user', text }]);
    setInput('');
    setLoading(true);
    try {
      const res = await api.post('/chat', { message: text, history });
      setMessages((l) => [...l, { id: Date.now() + 1, role: 'assistant', text: res.answer, source: res.source }]);
    } catch (e) {
      setMessages((l) => [...l, { id: Date.now() + 1, role: 'assistant', error: true, text: e.message || 'Something went wrong. Please try again.' }]);
    }
    setLoading(false);
  };

  const onKey = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
  const onlyIntro = messages.length === 1;

  return (
    <>
      {open && (
        <section role="dialog" aria-label={`${BOT_NAME} assistant`} className="card fixed bottom-20 right-4 z-40 flex h-[34rem] max-h-[75vh] w-[23rem] max-w-[calc(100vw-2rem)] flex-col shadow-2xl">
          <header className="flex items-center gap-3 border-b border-navy-line px-4 py-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-violet to-cyan text-base">🤖</span>
            <div className="min-w-0 flex-1"><p className="font-semibold leading-tight">{BOT_NAME}</p><p className="truncate text-[11px] text-ink-muted">{BOT_TAGLINE}</p></div>
            <button onClick={() => setMessages([intro])} className="rounded-lg px-2 py-1 text-xs text-ink-muted hover:bg-navy-raised hover:text-ink" title="Start a new conversation">Clear</button>
            <button onClick={() => setOpen(false)} className="rounded-lg p-1 text-ink-muted hover:bg-navy-raised hover:text-ink" aria-label="Close assistant">✕</button>
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
            {messages.map((m) => <Bubble key={m.id} m={m} />)}
            {onlyIntro && (
              <div className="flex flex-wrap gap-2 pt-1">
                {suggestionsFor(user.role).map((s) => <button key={s} onClick={() => send(s)} className="rounded-full border border-navy-line bg-navy px-3 py-1.5 text-left text-xs text-ink-muted transition hover:border-violet/60 hover:text-ink">{s}</button>)}
              </div>
            )}
            {loading && <div className="flex justify-start"><div className="rounded-2xl rounded-bl-md bg-navy-raised px-4 py-3 text-ink-muted" aria-label={`${BOT_NAME} is typing`}><span className="animate-pulse">● ● ●</span></div></div>}
            <div ref={bottom} />
          </div>
          <div className="border-t border-navy-line p-3">
            <div className="flex items-end gap-2">
              <textarea ref={field} rows={1} maxLength={MAX_LEN} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKey} placeholder={`Ask ${BOT_NAME}…`}
                className="input max-h-28 min-h-[2.5rem] flex-1 resize-none py-2" aria-label="Your question" />
              <button onClick={() => send()} disabled={loading || !input.trim()} className="rounded-xl bg-violet px-3.5 py-2.5 text-sm font-medium text-white transition hover:bg-violet-soft disabled:opacity-50" aria-label="Send">➤</button>
            </div>
            <p className="mt-2 text-[10px] text-ink-muted">{BOT_NAME} can make mistakes. Check important figures in the reports.</p>
          </div>
        </section>
      )}
      <button onClick={() => setOpen((o) => !o)} aria-label={open ? `Close ${BOT_NAME}` : `Open ${BOT_NAME}, the assistant`} aria-expanded={open}
        className="fixed bottom-4 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-violet to-cyan text-2xl shadow-glow transition hover:scale-105">
        {open ? '✕' : '💬'}
      </button>
    </>
  );
}
