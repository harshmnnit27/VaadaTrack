import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import HomePage from './pages/HomePage';
import AdminPage from './pages/AdminPage';
import Navbar from './components/layout/Navbar';
import { partyAPI, promiseAPI } from './services/api';

jest.mock('./services/api', () => ({
  partyAPI: { getAll: jest.fn() },
  promiseAPI: { getAll: jest.fn(), getStats: jest.fn(), getPendingEvidence: jest.fn() },
}));
jest.mock('./context/AuthContext', () => ({ useAuth: () => ({ isAdmin: true, user: { name: 'Reviewer' } }) }));
jest.mock('./context/ThemeContext', () => ({ useTheme: () => ({ dark: false, toggle: jest.fn() }) }));

function CurrentPath() {
  const { pathname, search } = useLocation();
  return <output>{pathname + search}</output>;
}

beforeEach(() => {
  partyAPI.getAll.mockResolvedValue({ data: [] });
  promiseAPI.getStats.mockResolvedValue({ data: { total: 12, byStatus: [{ _id: 'Fulfilled', count: 4 }] } });
  promiseAPI.getAll.mockResolvedValue({ data: { promises: [], total: 0, pages: 0 } });
  promiseAPI.getPendingEvidence.mockResolvedValue({ data: [] });
});

test('home links to filtered results and submits encoded search terms', async () => {
  render(<MemoryRouter><HomePage /><CurrentPath /></MemoryRouter>);
  await screen.findByText('12');
  expect(screen.getByRole('link', { name: '4 Fulfilled' }).getAttribute('href')).toBe('/promises?status=Fulfilled');
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: ' jobs & skills ' } });
  fireEvent.click(screen.getByText('Search'));
  expect(screen.getByRole('status').textContent).toBe('/promises?search=jobs%20%26%20skills');
});

test('navigation closes after choosing a destination', () => {
  render(<MemoryRouter><Navbar /><CurrentPath /></MemoryRouter>);
  const menu = screen.getByLabelText('Toggle navigation');
  fireEvent.click(menu);
  expect(menu.getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(screen.getByText('Compare'));
  expect(screen.getByRole('status').textContent).toBe('/compare');
  expect(menu.getAttribute('aria-expanded')).toBe('false');
});

test('dashboard opens the pending AI queue directly', async () => {
  render(<MemoryRouter><AdminPage /></MemoryRouter>);
  fireEvent.click(await screen.findByText('Private AI drafts'));
  await screen.findByText('No drafts awaiting review.');
  expect(screen.getByLabelText('Awaiting review only').checked).toBe(true);
  expect(promiseAPI.getAll).toHaveBeenCalledWith({ page: 1, limit: 30, review: 'pending' });
});

test('one failed request preserves the rest of the overview and allows retry', async () => {
  partyAPI.getAll.mockRejectedValueOnce(new Error('offline'));
  render(<MemoryRouter><HomePage /></MemoryRouter>);
  const retry = await screen.findByText('Retry');
  expect(screen.getByText('12')).toBeTruthy();
  fireEvent.click(retry);
  await screen.findByText('12');
  expect(screen.queryByText('Retry')).toBeNull();
});
