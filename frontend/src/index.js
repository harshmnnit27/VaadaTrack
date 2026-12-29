import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import { ReadingProvider } from './context/reading';
import App from './App';

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<React.StrictMode><ReadingProvider><App /></ReadingProvider></React.StrictMode>);

if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => console.warn('Offline mode unavailable.'));
}
