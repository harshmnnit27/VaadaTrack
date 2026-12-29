import React, { useEffect, useRef, useState } from 'react';
import { languages, useReading } from '../../context/reading';

export function locale(language, text='', fallback='en') {
  const selected = Object.keys(languages).find(code => languages[code][0] === language);
  const detected = /[\u0900-\u097f]/.test(text) ? 'hi' : /[\u0980-\u09ff]/.test(text) ? 'bn' :
    /[\u0b80-\u0bff]/.test(text) ? 'ta' : fallback;
  return (language === 'Hinglish' ? 'hi' : selected || detected) + '-IN';
}

export default function Speech({text, language}) {
  const {t} = useReading();
  const [playing,setPlaying] = useState(false);
  const [failed,setFailed] = useState(false);
  const active = useRef(null);
  const engine = window.speechSynthesis;
  useEffect(()=>()=>{ if (active.current) { active.current=null; engine.cancel(); } },[engine,text]);
  if (!engine || !window.SpeechSynthesisUtterance || !text) return null;
  function play() {
    engine.cancel();
    if (playing) { active.current=null; setPlaying(false); return; }
    setFailed(false);
    const speech=new window.SpeechSynthesisUtterance(text.replace(/^\s*\|?([ :|-]*---[ :|-]*)\|?\s*$/gm,'').replace(/<br\s*\/?>|\|/gi,', ').replace(/[*#_`]/g,''));
    speech.lang=locale(language,text);
    speech.rate=0.93;
    active.current=speech;
    speech.onend=speech.onerror=e=>{
      if (active.current !== speech) return;
      active.current=null;
      setPlaying(false);
      setFailed(!!e?.error && !['canceled','interrupted'].includes(e.error));
    };
    setPlaying(true);
    engine.speak(speech);
  }
  return <span><button type="button" className="btn-secondary text-xs" onClick={play}>{playing ? t('Stop') : '▷ '+t('Listen')}</button>
    {failed && <small role="alert"> No compatible voice available. Check device voice settings.</small>}</span>;
}
