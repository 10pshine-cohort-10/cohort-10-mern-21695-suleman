import { jest } from '@jest/globals';
import { authApi } from '../src/lib/authApi';
import { notesApi } from '../src/lib/notesApi';

const originalFetch = globalThis.fetch;
beforeEach(() => { globalThis.fetch = jest.fn(); });
afterEach(() => { globalThis.fetch = originalFetch; });

test('login sends credentials to the API and includes cookies', async () => {
  const user = { email: 'student@example.test' };
  const credentials = { ...user, password: 'test-only' };
  fetch.mockResolvedValue({ ok: true, json: async () => ({ user }) });
  expect(await authApi.login(credentials)).toEqual({ user });
  expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/login$/), expect.objectContaining({
    method: 'POST', credentials: 'include', body: JSON.stringify(credentials),
  }));
});

test('preserves the status and message of an expired session', async () => {
  fetch.mockResolvedValue({ ok: false, status: 401, json: async () => ({ message: 'Sign in' }) });
  await expect(authApi.me()).rejects.toMatchObject({ status: 401, message: 'Sign in' });
});

test.each([['POST', undefined, '/notes'], ['PUT', '42', '/notes/42']])(
  '%s saves the title and content to the correct route', async (method, id, path) => {
    const body = { title: 'Lecture', content: 'Study' };
    fetch.mockResolvedValue({ ok: true, json: async () => ({ note: body }) });
    await notesApi.save(body, id);
    const [url, options] = fetch.mock.calls[0];
    expect(url.endsWith(path)).toBe(true);
    expect(options).toMatchObject({ method, credentials: 'include', body: JSON.stringify(body) });
  }
);

test('does not parse a body on successful deletion', async () => {
  fetch.mockResolvedValue({ ok: true, status: 204 });
  await expect(notesApi.remove('23')).resolves.toBeUndefined();
  expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/notes\/23$/), expect.objectContaining({ method: 'DELETE' }));
});
