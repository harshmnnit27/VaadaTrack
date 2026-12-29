import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ReadingProvider } from './context/reading';
import ReadingControls from './components/layout/ReadingControls';
import SimpleExplanation from './components/promise/SimpleExplanation';
import Speech, { locale } from './components/common/Speech';
import { streamAnswer } from './services/chatStream';

jest.mock('./services/chatStream', () => ({ streamAnswer: jest.fn() }));
beforeEach(() => localStorage.clear());

test('reading preferences survive reopening the app', () => {
  const view = render(<ReadingProvider><ReadingControls closeMenu={()=>{}}/></ReadingProvider>);
  fireEvent.click(screen.getByText('अ / A'));
  fireEvent.click(screen.getByText('বাংলা'));
  fireEvent.click(screen.getByText('130%'));
  fireEvent.click(screen.getByRole('checkbox'));
  view.unmount();
  render(<ReadingProvider><div/></ReadingProvider>);
  const html = document.documentElement;
  expect(html.lang).toBe('bn');
  expect(html.style.fontSize).toBe('130%');
  expect(html.classList.contains('lite')).toBe(true);
});

test('read aloud detects scripts and stops playback on exit', () => {
  expect(locale('Auto','বাংলা')).toBe('bn-IN');
  expect(locale('Auto','தமிழ்')).toBe('ta-IN');
  window.speechSynthesis = { speak:jest.fn(), cancel:jest.fn() };
  window.SpeechSynthesisUtterance = class {};
  try {
    const view = render(<Speech text="वादे" language="Auto"/>);
    fireEvent.click(screen.getByRole('button'));
    expect(window.speechSynthesis.speak).toHaveBeenCalledWith(expect.objectContaining({lang:'hi-IN'}));
    window.speechSynthesis.cancel.mockClear();
    view.unmount();
    expect(window.speechSynthesis.cancel).toHaveBeenCalled();
  } finally {
    delete window.speechSynthesis;
    delete window.SpeechSynthesisUtterance;
  }
});

test('simple explanations request the selected language and display the response', async () => {
  localStorage.setItem('vt.reading', JSON.stringify({lang:'ta',size:100,lite:false}));
  streamAnswer.mockImplementationOnce(async (_,signal,receive)=>receive({text:'புதிய பள்ளிகள்'}));
  render(<ReadingProvider><SimpleExplanation promise={{title:'New schools'}}/></ReadingProvider>);
  fireEvent.click(screen.getByRole('button'));
  await screen.findByText('புதிய பள்ளிகள்');
  expect(streamAnswer.mock.calls[0][0]).toMatchObject({language:'Tamil',simple:true,ids:[]});
});
