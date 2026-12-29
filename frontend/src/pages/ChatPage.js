import Parliament from '../components/layout/Parliament';
import AnswerMarkdown from '../components/common/AnswerMarkdown';
import { useReading } from '../context/reading';
import Speech, { locale } from '../components/common/Speech';
import { languages } from '../context/reading';
import React, { useEffect, useRef, useState } from 'react';
import { manifestoAPI } from '../services/api';
import { streamAnswer } from '../services/chatStream';
import { useAuth } from '../context/AuthContext';
import CitationList from '../components/common/CitationList';

const modes = ['General chat', 'Ask a manifesto'];
const starters = ['What is a manifesto?', 'What education reforms are proposed?', 'What are the job creation targets?'];
const followUps = ['Which deadlines are mentioned?', 'What numbers support that?', 'What remains unclear?'];

function readHistory(key) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));
    return Array.isArray(saved) ? saved : [];
  } catch { return []; }
}

export default function ChatPage() {
  const { user, loading } = useAuth();
  if (loading) return null;
  const account = user?._id || 'guest';
  return <Assistant key={account} account={account} />;
}

function Assistant({ account }) {
  const { t, lang } = useReading();
  const [docs, setDocs] = useState([]);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState(0);
  const [manifestoId, setManifestoId] = useState('');
  const [reply, setLanguage] = useState('');
  const language = reply || (lang === 'en' ? 'Auto' : languages[lang][0]);
  const selected = mode && manifestoId ? [manifestoId] : [];
  const ready = !mode || docs.some(doc => doc._id === manifestoId);
  const storageKey = 'vt.chat.' + account + '.' + (mode ? manifestoId || 'unselected' : 'general');

  useEffect(() => {
    if (!mode || docs.length) return;
    manifestoAPI.getAll().then(({ data }) => setDocs(data.filter(m => m.status === 'indexed')))
      .catch(() => setFailed(true));
  }, [mode, docs.length]);

  return <div className="chat-page max-w-5xl mx-auto px-4 py-8">
    <div className="chat-heading">
      <Parliament/>
      <p className="vt-kicker">VaadaBot</p>
      <h1>{t('Ask about election promises')}</h1>
    </div>
    <div className="chat-settings card p-4 mb-4">
      <div className="flex flex-wrap gap-2 items-center">
        {modes.map((name, i) => <button key={name} aria-pressed={mode === i}
          className={mode === i ? 'vt-action' : 'px-3 py-2 rounded-lg border'}
          onClick={() => setMode(i)}>{t(name)}</button>)}
        <select aria-label="Reply language" className="select sm:ml-auto" style={{ width: 'auto' }}
          value={language} onChange={e => setLanguage(e.target.value)}>
          {['Auto', 'English', 'Hindi', 'Hinglish', 'Bengali', 'Tamil'].map(name =>
            <option key={name} value={name}>{name === 'Auto' ? 'Match my language' : name}</option>)}
        </select>
      </div>
      {mode === 1 && <select className="select mt-3" aria-label="Manifesto"
        value={manifestoId} onChange={e => setManifestoId(e.target.value)}>
        <option value="">{t('Select a manifesto')}</option>
        {docs.map(m =>
          <option key={m._id} value={m._id}>{m.party?.abbreviation || m.party?.name} · {m.election}</option>)}
      </select>}
      <p className="text-xs mt-3" style={{ color: 'var(--text-muted)' }}>
        {!mode ? 'General answers can be inaccurate. Choose a manifesto for document citations.' :
          failed ? 'Unable to load manifestos.' : !docs.length ? 'No indexed documents available yet.' :
          'Answers use selected manifesto excerpts. Check the quoted text before relying on an answer.'}
      </p>
    </div>
    <Conversation key={storageKey} storageKey={storageKey} ids={selected} ready={ready} language={language}/>
  </div>;
}

function Conversation({ storageKey, ids, ready, language }) {
  const {t,lang} = useReading();
  const [messages, setMessages] = useState(() => readHistory(storageKey));
  const [input, setInput] = useState('');
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [listening, setListening] = useState(false);
  const request = useRef(null);
  const voice = useRef(null);
  const windowRef = useRef(null);
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  useEffect(() => () => {
    request.current?.abort();
    voice.current?.abort();
  }, []);
  const latestQuestion = draft?.[0] || messages[messages.length - 2];
  useEffect(() => {
    const box = windowRef.current;
    // Keep the start of a new answer visible as it streams.
    const question = box.querySelector('.chat-question:last-of-type');
    if (question) box.scrollTop = question.offsetTop - 16;
  }, [latestQuestion]);

  function save(next) {
    setMessages(next);
    try {
      if (next.length) sessionStorage.setItem(storageKey, JSON.stringify(next));
      else sessionStorage.removeItem(storageKey);
    } catch { setError('Browser storage unavailable. History will only last on this page.'); }
  }

  function dictate() {
    if (listening) return voice.current?.stop();
    const rec = new Recognition();
    voice.current = rec;
    rec.lang = locale(language,'',lang);
    rec.onresult = e => setInput(value => (value + ' ' + e.results[0][0].transcript).trim().slice(0, 4000));
    rec.onerror = () => setError('Voice input unavailable. Check microphone permissions or type your question.');
    rec.onend = () => setListening(false);
    setError('');
    setListening(true);
    try { rec.start(); } catch { setListening(false); setError('Voice input unavailable.'); }
  }

  async function send(e) {
    e.preventDefault();
    if (!ready || !input.trim() || draft || listening) return;
    const controller = new AbortController();
    request.current = controller;
    const question = { role: 'user', content: input.trim() };
    const history = [...messages, question];
    let answer = { role: 'assistant', language, content: '', sources: [] };
    setError('');
    setDraft([question, answer]);
    setInput('');
    try {
      await streamAnswer({
        language, ids, messages: history.slice(-12).map(({ role, content }) => ({ role, content })),
      }, controller.signal, event => {
        answer = { ...answer, content: answer.content + (event.text || ''), sources: event.sources || answer.sources };
        setDraft([question, answer]);
      });
      if (!answer.content.trim()) throw new Error('Empty response. Try a more specific question.');
      if (!controller.signal.aborted) save([...history, answer].slice(-24));
    } catch (err) {
      setInput(question.content);
      setError(controller.signal.aborted ? 'Stopped. Your question is ready to edit.' : err.message);
    } finally {
      setDraft(null);
    }
  }

  return <>
    <div className="flex justify-between items-center text-xs mb-2">
      <span>Last 12 exchanges per selection in this tab</span>
      <button disabled={!!draft || !messages.length} onClick={() => { setError(''); save([]); }}
        className="underline disabled:opacity-50">{t('Clear chat')}</button>
    </div>
    <div ref={windowRef} className="chat-log card space-y-5 overflow-y-auto">
      {!messages.length && !draft && <div className="text-center py-12">
        <h2 className="text-xl mb-2">{ready ? t('What would you like to know?') : 'Choose a manifesto to start'}</h2>
        <p>{!ready || ids.length ? 'Ask about a policy, a specific target or an election deadline.' : 'Try a suggested question below or write your own.'}</p>
      </div>}
      {[...messages, ...(draft || [])].map((msg, i) => msg.role === 'user' ?
        <p className="ml-auto rounded-xl px-4 py-3 max-w-[85%] w-fit break-words text-white chat-question" key={i}>{msg.content}</p> :
        <div key={i} className="chat-response min-w-0 break-words">
          <AnswerMarkdown>
            {msg.content || 'Preparing answer…'}
          </AnswerMarkdown>
          {i < messages.length && <Speech text={msg.content} language={msg.language}/>}
          <CitationList sources={msg.sources}/>
        </div>)}
    </div>
    {error && <p role="alert" className="my-2 text-red-600">{error}</p>}
    <div className="chat-suggestions flex flex-wrap gap-2 my-3">
      {(messages.length ? followUps : starters).map(q => <button key={q} className="text-xs border rounded-full px-3 py-2"
        disabled={!!draft} onClick={() => setInput(q)}>{q}</button>)}
    </div>
    <form onSubmit={send} className="chat-compose flex gap-2 flex-wrap">
      <input aria-label="Question" className="input flex-1 min-w-0" value={input} maxLength={4000}
        disabled={!!draft} onChange={e => setInput(e.target.value)} placeholder={t('Ask VaadaBot…')} />
      {Recognition && <button type="button" disabled={!!draft} onClick={dictate} className="border rounded-lg px-3">
        {listening ? t('Stop') : t('Dictate')}</button>}
      {draft ? <button key="stop" className="vt-action" type="button" onClick={() => request.current.abort()}>{t('Stop')}</button> :
        <button key="send" className="vt-action disabled:opacity-50" disabled={!ready || !input.trim() || listening}>{t('Send')}</button>}
    </form>
  </>;
}
