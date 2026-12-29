import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RegisterPage } from './pages/AuthPages';
import { useAuth } from './context/AuthContext';

jest.mock('./context/AuthContext', () => ({ useAuth: jest.fn() }));

test('email comes first and verification preserves leading zeroes', async () => {
  const requestCode = jest.fn().mockResolvedValue({});
  const register = jest.fn().mockRejectedValue({ response: { data: { message: 'Incorrect code' } } });
  useAuth.mockReturnValue({ requestCode, register });
  render(<MemoryRouter><RegisterPage/></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'voter@example.org' } });
  fireEvent.click(screen.getByText('Send verification code'));
  const code = await screen.findByLabelText('Email verification code');
  expect(requestCode).toHaveBeenCalledWith('voter@example.org');
  expect(register).not.toHaveBeenCalled();
  expect(screen.getByText(/Resend in/).disabled).toBe(true);
  for (const [input, value] of [[code, '012345'], [screen.getByLabelText('Full name'), 'Voter'],
    [screen.getByLabelText('Password'), 'a long test password']]) {
    fireEvent.change(input, { target: { value } });
  }
  fireEvent.click(screen.getByText('Verify and create account'));
  await waitFor(() => expect(register).toHaveBeenCalledWith('Voter', 'voter@example.org', 'a long test password', '012345'));
  await screen.findByText('Incorrect code');
  fireEvent.click(screen.getByText('Change email'));
  expect(screen.queryByLabelText('Email verification code')).toBeNull();
});
