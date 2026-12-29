import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { TextDecoder, TextEncoder } from 'util';
import ChatPage from './pages/ChatPage';
import { streamAnswer } from './services/chatStream';

jest.mock('remark-gfm', () => () => {});
jest.mock('react-markdown', () => ({ children }) => children, { virtual: true });
jest.mock('./context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
jest.mock('./services/api', () => ({
  manifestoAPI: { getAll: async () => ({ data: [
    { _id: 'a', party: { abbreviation: 'P' }, election: '2024', status: 'indexed' },
    { _id: 'b', party: { abbreviation: 'Q' }, election: '2024', status: 'indexed' },
  ] }) },
}));

const originalFetch = global.fetch;
const originalDecoder = global.TextDecoder;

function simulate(events) {
  const bytes = new TextEncoder().encode(events.map(e => JSON.stringify(e) + '\n').join(''));
  let start = 0;
  global.TextDecoder = TextDecoder;
  global.fetch = jest.fn(async () => ({
    ok: true,
    body: { getReader: () => ({
      read: async () => start < bytes.length ? { value: bytes.slice(start, ++start) } : { done: true },
      releaseLock() {},
    }) },
  }));
}

afterEach(() => {
  sessionStorage.clear();
  global.fetch = originalFetch;
  global.TextDecoder = originalDecoder;
});

test('split UTF-8 tokens, citations and per-selection history survive streaming', async () => {
  simulate([{ sources: [{ number: 1, party: 'P', election: '2024', manifestoId: 'a', page: 5, text: 'excerpt' }] },
    { text: 'शिक्षा [1]' }, { done: true }]);
  render(<ChatPage />);
  fireEvent.click(screen.getByText('Ask a manifesto'));
  await screen.findByText('P · 2024');
  expect(screen.getByText('Choose a manifesto to start')).toBeTruthy();
  expect(screen.queryByText('Compare two')).toBeNull();
  expect(screen.getAllByRole('combobox')).toHaveLength(2);
  fireEvent.change(screen.getByLabelText('Manifesto'), { target: { value: 'a' } });
  fireEvent.change(screen.getByLabelText('Question'), { target: { value: 'Education?' } });
  fireEvent.click(screen.getByText('Send'));
  await screen.findByText('शिक्षा [1]');
  expect(screen.getByText(/Open original PDF/).getAttribute('href')).toBe('/api/manifestos/a/pdf#page=5');
  fireEvent.click(screen.getByText('General chat'));
  expect(screen.queryByText('शिक्षा [1]')).toBeNull();
  fireEvent.click(screen.getByText('Ask a manifesto'));
  expect(screen.getByText('शिक्षा [1]')).toBeTruthy();
  fireEvent.click(screen.getByText('Clear chat'));
  expect(screen.queryByText('शिक्षा [1]')).toBeNull();
});

test('an incomplete stream is never committed as an answer', async () => {
  simulate([{ text: 'Incomplete' }]);
  await expect(streamAnswer({}, undefined, () => {})).rejects.toThrow('interrupted');
});
