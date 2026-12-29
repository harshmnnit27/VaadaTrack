import outlines from './components/insights/india.json';
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import InsightsPage from './pages/InsightsPage';
import { regionFor, regions, summarize, loadInsights } from './components/insights/data';
import { partyAPI, promiseAPI } from './services/api';

jest.mock('./services/api', () => ({ manifestoAPI: { getAll: async () => ({data:[{status:'indexed',sourceUrl:'https://sansad.in/doc.pdf',election:'Punjab Assembly 2017'}]}) }, partyAPI: { getAll: jest.fn() }, promiseAPI: { getAll: jest.fn() } }));

beforeEach(() => partyAPI.getAll.mockResolvedValue({ data: [
  { _id: 'b', name: 'Beta', state: 'National' },
  { _id: 'c', name: 'Regional', states: ['Punjab','Delhi'] },
  { _id: 'd', name: 'Outside', state: 'Punjab' },
] }));

const records = ['Fulfilled', 'Partially Fulfilled', 'Pending', 'Broken'].map((status, i) => ({
  _id: String(i), status, year: i < 2 ? 2020 : 2024, title: 'Commitment ' + i,
  category: i === 0 ? 'Health' : 'Education',
  election: i < 2 ? 'Delhi Assembly 2020' : 'Lok Sabha 2024',
  party: { _id: i === 3 ? 'b' : 'a', name: i === 3 ? 'Beta' : 'Alpha' },
}));

test('all 36 regions have geographic boundaries and national promises remain separate', () => {
  expect(Object.keys(outlines)).toHaveLength(36);
  regions.forEach(([code]) => expect(outlines[code]).toMatch(/^M.*Z$/));
  regions.forEach(([code, name]) => expect(regionFor(name + ' Assembly')).toBe(code));
  expect(regionFor('UP Assembly 2022')).toBe('UP');
  expect(regionFor('Delhi Lok Sabha 2024')).toBe('national');
  expect(regionFor('Assembly 2024')).toBe('other');
});

test('score weights partial fulfillment and distinguishes absent data', () => {
  expect(summarize(records)).toEqual({ counts: [1, 1, 1, 1, 0, 0], score: 38 });
  expect(summarize([{status:'In Progress'}, {status:'Unverifiable'}]).counts).toEqual([0, 0, 0, 0, 1, 1]);
  expect(summarize([]).score).toBeNull();
  expect(summarize(records.slice(2)).score).toBe(0);
});

test('all pages contribute and incomplete results fail visibly', async () => {
  for (const rows of [records.slice(0,2), records.slice(2)]) {
    promiseAPI.getAll.mockResolvedValueOnce({ data: { promises: rows, pages: 2, total: 4 } });
  }
  expect(await loadInsights()).toHaveLength(4);
  promiseAPI.getAll.mockResolvedValueOnce({ data: { promises: [], pages: 1, total: 4 } });
  await expect(loadInsights()).rejects.toThrow('Incomplete');
});

test('region, topic, year and party filters update reports and reset', async () => {
  promiseAPI.getAll.mockResolvedValue({ data: { promises: records, pages: 1, total: 4 } });
  render(<MemoryRouter><InsightsPage /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Delhi, 2 promises' }));
  expect(screen.getByText('75%')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Health/ }));
  expect(screen.getByText('100%')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Election year'), { target: { value: '2024' } });
  expect(screen.getByText('No report cards for this selection.')).toBeTruthy();
  fireEvent.click(screen.getByText('Reset'));
  fireEvent.change(screen.getByLabelText('Party'), { target: { value: 'a' } });
  expect(screen.getByText('50%')).toBeTruthy();
  expect(screen.getByText('Commitment 0').getAttribute('href')).toBe('/promises/0');
});

test('map labels select local promises and include relevant parties without data', async () => {
  promiseAPI.getAll.mockResolvedValue({ data: { promises: records, pages: 1, total: 4 } });
  const { container } = render(<MemoryRouter><InsightsPage /></MemoryRouter>);
  await screen.findByRole('button', {name:'Delhi, 2 promises'});
  expect(container.querySelectorAll('.ins-label')).toHaveLength(36);
  fireEvent.click([...container.querySelectorAll('tspan')].find(el => el.textContent === 'Delhi'));
  await screen.findByText('Regional ↗');
  await screen.findByRole('button',{ name: 'Punjab, manifesto available' });
  const panel = screen.getByLabelText('Regional parties and promises');
  expect(panel.textContent).toContain('Beta');
  expect(panel.textContent).toContain('Commitment 0');
  expect(panel.textContent).not.toContain('Commitment 2');
  expect(panel.textContent).not.toContain('Outside');
  fireEvent.change(screen.getByLabelText('Region'), {target:{value:'PB'}});
  expect(panel.textContent).toContain('Outside');
  expect(panel.textContent).not.toContain('Commitment 0');
});

test('heatmap separates a zero score from no records and links rankings to pledges', async () => {
  promiseAPI.getAll.mockResolvedValue({data:{promises:records,pages:1,total:records.length}});
  render(<MemoryRouter><InsightsPage/></MemoryRouter>);
  fireEvent.click(await screen.findByText('Fulfillment heatmap'));
  expect(screen.getByRole('button',{name:'Delhi, 2 promises, score 75%'})).toBeTruthy();
  expect(screen.getByRole('button',{name:'Goa, no data'})).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Party rankings'}));
  expect(screen.getByText('Topic scores')).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Election comparison'}));
  expect(screen.getByText('No comparable elections')).toBeTruthy();
});
