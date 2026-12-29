import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import './answer.css';

import { answerFormat } from './answerFormat';

const plugins = [remarkGfm, answerFormat];
const elements = ['p','strong','em','del','ul','ol','li','h1','h2','h3','h4','h5','h6',
  'blockquote','code','pre','br','hr','table','thead','tbody','tr','th','td'];
const components = {
  table: ({ children }) => <div className="answer-table" role="region" aria-label="Answer table" tabIndex={0}>
    <table>{children}</table>
  </div>,
  th: ({ children }) => <th scope="col">{children}</th>,
};

export default React.memo(function AnswerMarkdown({children}) {
  return <div className="answer-markdown">
    <ReactMarkdown remarkPlugins={plugins} components={components} skipHtml
      allowedElements={elements} unwrapDisallowed>{children}</ReactMarkdown>
  </div>;
});
