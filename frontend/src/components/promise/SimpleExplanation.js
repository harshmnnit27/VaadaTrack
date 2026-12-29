import React, { useState, useEffect, useRef } from 'react';
import { languages, useReading } from '../../context/reading';
import { streamAnswer } from '../../services/chatStream';
import Speech from '../common/Speech';

export default function SimpleExplanation({promise}) {
  const {lang,t} = useReading();
  const language=languages[lang][0];
  const [answer,setAnswer]=useState('');
  const [busy,setBusy]=useState(false);
  const [failed,setFailed]=useState(false);
  const request=useRef(null);
  useEffect(()=>()=>request.current?.abort(),[]);
  async function explain() {
    const controller=new AbortController();
    request.current=controller;
    setBusy(true); setFailed(false);
    try {
      let content='';
      await streamAnswer({language, ids:[],simple:true,messages:[{role:'user',content:JSON.stringify({
        title:promise.title, description:promise.description, election:promise.election, status:promise.status,
      })}]},controller.signal, event=>{content+=event.text || '';});
      if (!content.trim()) throw new Error('Empty explanation');
      setAnswer(content);
    } catch { if (!controller.signal.aborted) setFailed(true); }
    finally { setBusy(false); }
  }
  return <section className="my-4 space-y-2">
    <div className="flex gap-2 flex-wrap">
      <Speech text={answer || [promise.title,promise.description].filter(Boolean).join('. ')} language={answer ? language : 'Auto'}/>
      {!answer && <button className="btn-secondary" disabled={busy} onClick={explain}>{busy ? '…' : t('Explain simply')} · {languages[lang][1]}</button>}
    </div>
    {failed && <p role="alert">Explanation unavailable. Please retry when connected.</p>}
    {answer && <div className="rounded-lg p-4" style={{background:'var(--bg-muted)'}}>
      <strong>{t('AI explanation · Check the original wording')}</strong>
      <p className="mt-2 whitespace-pre-wrap" aria-live="polite">{answer}</p>
    </div>}
  </section>;
}
