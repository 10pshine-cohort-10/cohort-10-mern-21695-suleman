import { jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { DashboardPage } from '../src/pages/DashboardPage';
import { authApi, AuthError } from '../src/lib/authApi';
import { notesApi } from '../src/lib/notesApi';
import { richPrefix } from '../src/lib/noteContent';

const user = { firstName: 'Test', lastName: 'Student', email: 'student@example.test' };
const notes = [
  { id: '1', title: 'Math', content: richPrefix + '<p>Algebra</p>', updatedAt: new Date().toISOString() },
  { id: '2', title: '', content: 'Biology', updatedAt: '2020-01-01T00:00:00Z' },
];

beforeEach(() => {
  jest.spyOn(notesApi, 'list').mockResolvedValue({ notes });
});
afterEach(() => jest.restoreAllMocks());

function openDashboard() {
  const logout = jest.fn();
  render(<DashboardPage user={user} onLogout={logout} />);
  return logout;
}

test('combines text search and date filters and clears empty results', async () => {
  openDashboard();
  await screen.findByText('Math');
  fireEvent.change(screen.getByLabelText('Search notes'), { target: { value: 'aLGeBra' } });
  expect(screen.queryByText('Biology')).toBeNull();
  fireEvent.change(screen.getByLabelText('Filter notes'), { target: { value: 'untitled' } });
  fireEvent.click(screen.getByText('Clear filters'));
  expect(screen.getByText('Biology')).toBeVisible();
  fireEvent.change(screen.getByLabelText('Filter notes'), { target: { value: 'week' } });
  expect(screen.queryByText('Biology')).toBeNull();
  expect(screen.getByText('Math')).toBeVisible();
});

test('recovers from a failed load and shows the empty state', async () => {
  notesApi.list.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce({ notes: [] });
  openDashboard();
  fireEvent.click(await screen.findByText('Try again'));
  expect(await screen.findByText('No notes yet')).toBeVisible();
});

test('ends the session on a 401 response', async () => {
  notesApi.list.mockRejectedValueOnce(new AuthError('Expired', 401));
  const logout = openDashboard();
  await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
});

test('shows the profile and keeps the user signed in when logout fails', async () => {
  jest.spyOn(authApi, 'logout').mockRejectedValueOnce(new Error('Offline')).mockResolvedValue({ success: true });
  const logout = openDashboard();
  await screen.findByText('Math');
  fireEvent.click(screen.getByText('Profile'));
  expect(within(screen.getByRole('main')).getByText(user.email)).toBeVisible();
  fireEvent.click(screen.getByText('Log out'));
  await screen.findByRole('alert');
  expect(logout).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Log out'));
  await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
});
