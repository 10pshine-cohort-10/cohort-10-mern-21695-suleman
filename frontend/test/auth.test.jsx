import { Recovery } from '../src/components/AuthOptions';
import { jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { authApi, AuthError } from '../src/lib/authApi';
import { notesApi } from '../src/lib/notesApi';
import { LoginPage } from '../src/pages/LoginPage';
import { SignupPage } from '../src/pages/SignupPage';
import App from '../src/App';

const email = 'test@example.test';
const password = 'example-only';

beforeEach(() => {
  jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
  window.history.replaceState({}, '', '/');
});

function fill(id, value) {
  fireEvent.change(document.getElementById(id), { target: { value } });
}

test('a rejected login displays the server message and allows retry', async () => {
  const navigate = jest.fn();
  jest.spyOn(authApi, 'login').mockRejectedValueOnce(new AuthError('Invalid credentials', 401))
    .mockResolvedValueOnce({ success: true });
  const { container } = render(<LoginPage onNavigate={navigate} />);
  fill('login-email', email);
  fill('login-password', password);
  fireEvent.submit(container.querySelector('form'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Invalid credentials');
  expect(navigate).not.toHaveBeenCalled();
  fireEvent.submit(container.querySelector('form'));
  await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
});

test('signup requires acceptance and sends the completed form', async () => {
  const navigate = jest.fn();
  jest.spyOn(authApi, 'register').mockResolvedValue({ success: true });
  const { container } = render(<SignupPage onNavigate={navigate} />);
  fill('signup-first-name', 'Test');
  fill('signup-last-name', 'Student');
  fill('signup-email', email);
  fill('signup-password', password);
  const submit = container.querySelector('button[type="submit"]');
  expect(submit).toBeDisabled();
  fireEvent.click(screen.getByText(/I agree to the Terms/));
  expect(screen.getByRole('checkbox')).toBeChecked();
  fireEvent.click(submit);
  await waitFor(() => expect(navigate).toHaveBeenCalledWith('/dashboard'));
  expect(authApi.register).toHaveBeenCalledWith({ firstName: 'Test', lastName: 'Student', email, password });
});

test('a signed-out visit to the dashboard redirects to login', async () => {
  window.history.replaceState({}, '', '/dashboard///');
  jest.spyOn(authApi, 'me').mockRejectedValue(new AuthError('Log in', 401));
  jest.spyOn(notesApi, 'list');
  render(<App />);
  await waitFor(() => expect(window.location.pathname).toEqual('/login'));
  expect(notesApi.list).not.toHaveBeenCalled();
});

test('a restored session skips login and loads personal notes', async () => {
  window.history.replaceState({}, '', '/login');
  jest.spyOn(authApi, 'me').mockResolvedValue({ user: { id: '1', firstName: '', lastName: '', email } });
  jest.spyOn(notesApi, 'list').mockResolvedValue({ notes: [] });
  render(<App />);
  expect(await screen.findByText('No notes yet')).toBeVisible();
  expect(window.location.pathname).toEqual('/dashboard');
});

test('a connection failure keeps notes hidden and offers a retry', async () => {
  window.history.replaceState({}, '', '/dashboard');
  jest.spyOn(authApi, 'me').mockRejectedValue(new Error('Offline'));
  render(<App />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Try again');
  expect(screen.queryByText('New note')).toBeNull();
});

test('focus preserves a loaded dashboard on temporary failure but honors logout', async () => {
  window.history.replaceState({}, '', '/dashboard');
  jest.spyOn(authApi, 'me').mockResolvedValueOnce({ user: { id: '1', firstName: '', lastName: '', email } })
    .mockRejectedValueOnce(new AuthError('Unavailable', 503)).mockRejectedValueOnce(new AuthError('Login', 401));
  jest.spyOn(notesApi, 'list').mockResolvedValue({ notes: [] });
  render(<App />);
  await screen.findByText('No notes yet');
  fireEvent.focus(window);
  await waitFor(() => expect(authApi.me).toHaveBeenCalledTimes(2));
  expect(screen.getByText('No notes yet')).toBeVisible();
  fireEvent.focus(window);
  await waitFor(() => expect(window.location.pathname).toBe('/login'));
});

test('provider signup waits for explicit consent and leaves email empty', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ providers: ['google', 'github'] }) });
    render(<SignupPage onNavigate={jest.fn()} />);
    expect(await screen.findByText('Continue with Google')).toBeDisabled();
    expect(screen.getByText('Continue with GitHub')).toBeDisabled();
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(screen.getByText('Continue with Google')).toBeEnabled();
    expect(document.getElementById('signup-email')).toHaveValue('');
  } finally {
    globalThis.fetch = original;
  }
});

test('recovery reports a delivery failure and allows retry', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = jest.fn()
      .mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({ message: 'Mail unavailable' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ message: 'Check your inbox' }) });
    render(<Recovery reset={false} />);
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: email } });
    fireEvent.click(screen.getByText('Send reset link'));
    expect(await screen.findByText('Mail unavailable')).toBeVisible();
    fireEvent.click(screen.getByText('Send reset link'));
    expect(await screen.findByText('Check your inbox')).toBeVisible();
    expect(screen.queryByText('Send reset link')).toBeNull();
  } finally {
    globalThis.fetch = original;
  }
});

test('reset uses the URL fragment once and clears it on success', async () => {
  const original = globalThis.fetch;
  try {
    window.history.replaceState({}, '', '/reset#reset=example');
    globalThis.fetch = jest.fn().mockResolvedValue({ ok: true, status: 204 });
    render(<App />);
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: password } });
    fireEvent.click(screen.getByText('Change password'));
    expect(await screen.findByText(/Password changed/)).toBeVisible();
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/auth\/reset$/), expect.objectContaining({
      body: JSON.stringify({ token: 'example', password }),
    }));
    expect(window.location.hash).toBe('');
  } finally {
    globalThis.fetch = original;
  }
});
