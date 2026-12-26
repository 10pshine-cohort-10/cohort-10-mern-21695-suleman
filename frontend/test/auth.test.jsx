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
