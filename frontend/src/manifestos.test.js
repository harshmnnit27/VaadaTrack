import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ManifestosPage from './pages/ManifestosPage';
import { manifestoAPI } from './services/api';

jest.mock('remark-gfm', () => () => {});
jest.mock('react-markdown', () => ({ children }) => children, { virtual: true });
jest.mock('./context/AuthContext', () => ({ useAuth: () => ({ isAdmin: true }) }));
jest.mock('./services/api', () => ({
  manifestoAPI: {
    getAll: async () => ({ data: [] }),
    sansad: async () => ({ data: [{ id: 'fixture', party: 'Sample Party (SP)', label: '2024 (Hindi)',
      language: 'hin', year: '2024', url: 'https://sansad.in/uploads/test.pdf' }] }),
    importSansad: jest.fn(async () => ({ data: { _id: 'test' } })),
  },
  partyAPI: { getAll: async () => ({ data: [{ _id: 'abc', name: 'Sample Party', abbreviation: 'SP' }] }) },
}));

test('Sansad imports require confirmation and send catalogue ID instead of a URL', async () => {
  render(<ManifestosPage />);
  fireEvent.click(screen.getByText('+ Add Manifesto'));
  fireEvent.click(screen.getByText('Import official PDF'));
  fireEvent.change(await screen.findByLabelText('Official document'), { target: { value: 'fixture' } });
  fireEvent.change(screen.getByPlaceholderText('Election (e.g. Lok Sabha 2024)'), { target: { value: 'Lok Sabha 2024' } });
  const submit = screen.getByText('Import and index');
  expect(submit.disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(submit);
  await waitFor(() => expect(manifestoAPI.importSansad).toHaveBeenCalledWith({
    partyId: 'abc', electionType: 'Lok Sabha', election: 'Lok Sabha 2024', year: '2024',
    ocrLanguage: 'hin', entryId: 'fixture',
  }));
});
