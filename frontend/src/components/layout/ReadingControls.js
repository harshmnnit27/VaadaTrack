import React, { useEffect, useRef, useState } from 'react';
import { languages, useReading } from '../../context/reading';

export default function ReadingControls({closeMenu}) {
  const {lang,size,lite,t,change} = useReading();
  const [install,setInstall] = useState(null);
  const [open,setOpen] = useState(false);
  const box = useRef();
  useEffect(() => {
    function prompt(e) { e.preventDefault(); setInstall(e); }
    function outside(e) { if (!box.current?.contains(e.target)) setOpen(false); }
    window.addEventListener('beforeinstallprompt',prompt);
    document.addEventListener('pointerdown',outside);
    return () => {
      window.removeEventListener('beforeinstallprompt',prompt);
      document.removeEventListener('pointerdown',outside);
    };
  },[]);
  return <div className="reading" ref={box} onKeyDown={e => {if (e.key === 'Escape') setOpen(false);}}>
    <button className="reading-toggle" aria-label={t('Language & reading')} aria-expanded={open}
      onClick={() => {closeMenu(); setOpen(!open);}}>अ / A</button>
    {open && <section className="reading-panel card p-4 space-y-4">
      <h2>{t('Language & reading')}</h2>
      <div className="grid grid-cols-2 gap-2">
        {Object.entries(languages).map(([id,[,name]]) => <button key={id} lang={id} aria-pressed={lang===id}
          onClick={()=>change({lang:id})}>{name}</button>)}
      </div>
      <div><p className="mb-2">{t('Text size')}</p>
        <div className="flex gap-2">{[100,115,130].map(n=><button key={n} aria-pressed={size===n}
          onClick={()=>change({size:n})}>{n}%</button>)}</div>
      </div>
      <label className="flex gap-2 items-center"><input type="checkbox" checked={lite} onChange={e=>change({lite:e.target.checked})}/>{t('Save data')}</label>
      {install ? <button className="vt-action" onClick={async()=>{await install.prompt(); setInstall(null);}}>{t('Install app')}</button> :
        <details><summary className="cursor-pointer">{t('Install app')}</summary>
          <p className="text-sm mt-2">Use your browser’s Install option or Share → Add to Home Screen when available.</p>
        </details>}
    </section>}
  </div>;
}
