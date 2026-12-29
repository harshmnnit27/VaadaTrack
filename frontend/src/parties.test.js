import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PartiesPage from './pages/PartiesPage';

jest.mock('./services/api', () => ({
  partyAPI: { getAll: async () => ({ data: [
    { _id: '1', name: 'Bahujan Samaj Party', abbreviation: 'BSP', state: 'National' },
    { _id: '2', name: 'Tamilaga Vettri Kazhagam', abbreviation: 'TVK', state: 'Tamil Nadu', states: ['Tamil Nadu', 'Puducherry'] },
  ] }) },
}));

test('search, multi-state filtering and clear work without duplicate or misleading scores', async () => {
  render(<MemoryRouter><PartiesPage /></MemoryRouter>);
  const state = await screen.findByLabelText('State or union territory');
  expect(screen.getAllByText('Tamilaga Vettri Kazhagam')).toHaveLength(1);
  fireEvent.change(state, { target: { value: 'Puducherry' } });
  expect(screen.queryByText('Bahujan Samaj Party')).toBeNull();
  expect(screen.getByText('No promises tracked yet')).toBeTruthy();
  fireEvent.click(screen.getByText('Reset'));
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'bsp' } });
  expect(screen.getByText('Bahujan Samaj Party')).toBeTruthy();
  expect(screen.queryByText('Tamilaga Vettri Kazhagam')).toBeNull();
});
