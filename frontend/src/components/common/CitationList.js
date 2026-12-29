import React from 'react';

export default function CitationList({ sources = [], title = 'Manifesto excerpts' }) {
  if (!sources?.length) return null;
  return <div className="mt-4 text-sm not-prose">
    <h4 className="mb-2">{title}</h4>
    {sources.map((s, i) => (
      <details key={i} className="border-t py-2">
        <summary className="cursor-pointer font-medium">
          [{s.number || i + 1}] {s.party} · {s.election} · {s.page ? 'Page ' + s.page : 'Text excerpt'}{s.ocr && ' · OCR'}
        </summary>
        <blockquote className="my-2 pl-3 border-l-2 whitespace-pre-wrap">{s.text}</blockquote>
        {s.ocr && <p className="my-2">Machine-read text. Check names and numbers against the scanned page.</p>}
        {s.sourceUrl && <a href={s.sourceUrl + (s.page ? '#page=' + s.page : '')} target="_blank" rel="noopener noreferrer" className="block underline mb-2">Digital Sansad PDF ↗</a>}
        {s.page && s.manifestoId && (
          <a className="underline" href={(process.env.REACT_APP_API_URL || '/api') + '/manifestos/' + s.manifestoId + '/pdf#page=' + s.page}
            target="_blank" rel="noopener noreferrer">Open original PDF · page {s.page} ↗</a>
        )}
      </details>
    ))}
  </div>;
}
