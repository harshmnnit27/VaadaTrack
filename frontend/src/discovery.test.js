import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { Research, Deadline } from './components/promise/Verification';
import { promiseAPI } from './services/api';

jest.mock('./services/api', () => ({ promiseAPI: {discover: jest.fn()} }));

test('research preview requires explicit source review and displays partial outages', async () => {
  const item = { title:'Scheme update',source:'PIB',url:'https://pib.gov.in/doc',terms:['pmay'] };
  promiseAPI.discover.mockResolvedValue({data:{matches:{abc:[item]},unavailable:['News'],checkedAt:new Date()}});
  const review = jest.fn();
  render(<Research promise={{_id:'abc'}} review={review}/>);
  const button=await screen.findByText('Review source');
  expect(screen.getByText(/Unavailable feeds/).textContent).toContain('News');
  expect(review).not.toHaveBeenCalled();
  fireEvent.click(button);
  expect(review).toHaveBeenCalledWith(item);
});

test('deadline badge labels estimated dates without declaring a broken promise', () => {
  render(<Deadline deadline={{date:'2022-12-31',inferred:true,elapsed:true,needsReview:true}}/>);
  expect(screen.getByText(/Deadline passed/).textContent).toContain('estimated from year');
  expect(screen.queryByText(/Broken/)).toBeNull();
});
