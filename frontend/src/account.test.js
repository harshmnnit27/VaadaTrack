import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AccountProvider } from './context/AccountContext';
import { accountAPI } from './services/api';
import AccountPage from './pages/AccountPage';
import PromiseActions from './components/promise/PromiseActions';

const mockName = jest.fn();
jest.mock('./context/AuthContext', () => ({
  useAuth: () => ({ user: { name: 'Reader', _id: 'u1', role: 'user' }, updateName: mockName }),
}));
jest.mock('./services/api', () => ({ accountAPI: { get: jest.fn(), set: jest.fn(), read: jest.fn() } }));

function mount() {
  render(<MemoryRouter><AccountProvider><AccountPage /></AccountProvider></MemoryRouter>);
}

test('notifications mark only displayed updates read', async () => {
  const notification = { id: 'n', promiseId: 'p', title: 'Jobs', message: 'Pending → Fulfilled', at: '2025-01-02', unread: true };
  const data = { bookmarks: [], following: [], notifications: [notification] };
  accountAPI.get.mockResolvedValueOnce({ data }).mockResolvedValue({ data: { ...data, notifications: [{ ...notification, unread: false }] } });
  mount();
  fireEvent.click(await screen.findByText('Mark all as read'));
  await waitFor(() => expect(screen.queryByText('New')).toBeNull());
  expect(accountAPI.read).toHaveBeenCalledWith(notification.at);
  expect(screen.getByText('Jobs').closest('a').getAttribute('href')).toBe('/promises/p');
});

test('bookmarks and follows toggle independently on the promise page', async () => {
  const data = { bookmarks: [], following: [], notifications: [] };
  accountAPI.get.mockResolvedValueOnce({ data }).mockResolvedValue({ data: { ...data, bookmarks: [{ _id: 'p' }] } });
  render(<MemoryRouter><AccountProvider><PromiseActions id="p" /></AccountProvider></MemoryRouter>);
  await waitFor(() => expect(screen.getByText('Bookmark').disabled).toBe(false));
  fireEvent.click(screen.getByText('Bookmark'));
  await screen.findByText('Bookmarked');
  expect(accountAPI.set).toHaveBeenCalledWith('bookmarks', 'p', true);
  expect(screen.getByText('Follow').getAttribute('aria-pressed')).toBe('false');
});

test('profile saves a trimmed display name', async () => {
  accountAPI.get.mockResolvedValue({ data: { bookmarks: [], following: [], notifications: [] } });
  mount();
  fireEvent.click(screen.getByText('Profile'));
  fireEvent.change(screen.getByLabelText('Display name'), { target: { value: '  New name ' } });
  fireEvent.click(screen.getByText('Save changes'));
  await screen.findByText('Display name saved.');
  expect(mockName).toHaveBeenCalledWith('New name');
});
