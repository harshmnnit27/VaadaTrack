import React from 'react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { ForgotPasswordPage, LoginPage } from './pages/AuthPages';
import api from './services/api';
import { useAuth } from './context/AuthContext';

jest.mock('./context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('./services/api', () => ({ post: jest.fn() }));

test('forgot password checks confirmation and returns to login after verified reset', async () => {
  const logout = jest.fn();
  useAuth.mockReturnValue({ logout });
  api.post.mockResolvedValue({});
  render(<MemoryRouter initialEntries={['/login']}><Routes>
    <Route path="/login" element={<LoginPage/>}/>
    <Route path="/forgot-password" element={<ForgotPasswordPage/>}/>
  </Routes></MemoryRouter>);
  const email = 'example@example.org';
  const password = 'long replacement password';
  fireEvent.change(screen.getByPlaceholderText('you@example.com'), { target: { value: email } });
  fireEvent.click(screen.getByText('Forgot password?'));
  fireEvent.click(screen.getByText('Send reset code'));
  const field = await screen.findByLabelText('Email verification code');
  expect(api.post).toHaveBeenCalledWith('/auth/forgot-password', { email });
  fireEvent.change(field, {target:{value:'010203'}});
  fireEvent.change(screen.getByLabelText('New password'), {target:{value:password}});
  fireEvent.change(screen.getByLabelText('Confirm new password'), {target:{value:'incorrect confirmation'}});
  fireEvent.click(screen.getByText('Reset password'));
  expect(screen.getByRole('alert').textContent).toContain('do not match');
  expect(api.post).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText('Confirm new password'), {target:{value:password}});
  fireEvent.click(screen.getByText('Reset password'));
  await screen.findByText(/Password updated/);
  expect(api.post).toHaveBeenCalledWith('/auth/reset-password', {email, password, code:'010203'});
  expect(logout).toHaveBeenCalledTimes(1);
});
