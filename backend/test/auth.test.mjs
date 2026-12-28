import { createRequire } from 'node:module';
import { expect } from 'chai';
import { randomUUID } from 'node:crypto';
import 'dotenv/config';

if (!process.env.MYSQL_TEST_DATABASE || process.env.MYSQL_TEST_DATABASE === process.env.MYSQL_DATABASE) {
  throw new Error('Set MYSQL_TEST_DATABASE to a separate, initialized test database.');
}
process.env.MYSQL_DATABASE = process.env.MYSQL_TEST_DATABASE;
process.env.JWT_SECRET = randomUUID();
process.env.JWT_EXPIRES_IN = '1h';
const nodemailer = createRequire(import.meta.url)('nodemailer');
const { start } = await import('../src/server.mjs');
const { pool } = await import('../src/config/db.js');

describe('MySQL authentication and private notes', () => {
  const email = randomUUID() + '@example.test';
  const secondEmail = randomUUID() + '@example.test';
  const credentials = { email, password: randomUUID() };
  let server;
  let base;

  before(async () => {
    server = await start({ port: 0, host: '127.0.0.1' });
    base = 'http://127.0.0.1:' + server.address().port + '/api/auth';
  });

  afterEach(async () => {
    await pool.execute('DELETE FROM users WHERE email IN (?, ?)', [email, secondEmail]);
  });

  after(async () => {
    server.close();
    await pool.end();
  });

  function post(path, body, headers = {}) {
    return fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  }

  function me(headers) {
    return fetch(base + '/me', { headers });
  }

  async function register(address = email) {
    const response = await post('/register', { ...credentials, email: address });
    expect(response.status).to.equal(201);
    const { user } = await response.json();
    return { user, cookie: response.headers.get('set-cookie').split(';')[0] };
  }

  it('protects the profile from anonymous and invalid sessions', async () => {
    expect((await me()).status).to.equal(401);
    expect((await me({ Cookie: 'token=invalid' })).status).to.equal(401);
  });

  it('assigns independent request IDs and returns safe parser errors', async () => {
    const invalid = await fetch(base + '/login?private=test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Request-Id': 'untrusted' },
      body: '{"password":"private-value"',
    });
    expect(invalid.status).to.equal(400);
    expect(invalid.headers.has('x-powered-by')).to.equal(false);
    expect(await invalid.json()).to.deep.equal({ success: false, message: 'Invalid request body.' });
    const requestId = invalid.headers.get('x-request-id');
    expect(requestId).to.be.a('string').and.not.equal('untrusted');
    const large = await post('/register', { value: 'x'.repeat(525000) });
    expect(large.status).to.equal(413);
    expect(large.headers.get('x-request-id')).not.to.equal(requestId);
  });

  it('keeps unexpected database errors out of the response', async () => {
    const execute = pool.execute;
    try {
      pool.execute = async () => { throw new Error('private database details'); };
      const failed = await post('/login', credentials);
      expect(failed.status).to.equal(500);
      expect(await failed.json()).to.deep.equal({
        success: false, message: 'Request failed. Please try again.',
      });
    } finally {
      pool.execute = execute;
    }
  });

  it('rejects malformed fields and short passwords', async () => {
    for (const invalid of ['@example.test', 'x@@example.test', 'a b@test.dev', 'a@test', 'a@test..dev']) {
      expect((await post('/register', { ...credentials, email: invalid })).status).to.equal(400);
    }
    expect((await post('/register', { ...credentials, email: {} })).status).to.equal(400);
    expect((await post('/register', { email, password: 'short' })).status).to.equal(400);
  });

  it('creates one account under concurrent sign-ups and persists its session', async () => {
    const responses = await Promise.all([
      post('/register', credentials),
      post('/register', { ...credentials, email: ' ' + email.toUpperCase() + ' ' }),
    ]);
    expect(responses.map(response => response.status)).to.have.members([201, 409]);
    const created = responses.find(response => response.status === 201);
    const setCookie = created.headers.get('set-cookie');
    expect(setCookie).to.include('HttpOnly').and.include('SameSite=Lax').and.include('Expires=');
    const cookie = setCookie.split(';')[0];
    const { user } = await created.json();
    expect(user).to.have.keys('id', 'firstName', 'lastName', 'email');
    expect(user.email).to.equal(email);
    expect((await (await me({ Cookie: cookie })).json()).user).to.deep.equal(user);
    const [[row]] = await pool.execute('SELECT password_hash FROM users WHERE id = ?', [user.id]);
    expect(row.password_hash).to.match(/^\$2[aby]\$/);
  });

  it('rejects incorrect credentials', async () => {
    await register();
    expect((await post('/login', { email, password: 'incorrect' })).status).to.equal(401);
  });

  it('revokes only the logged-out session, including its bearer token', async () => {
    const { cookie } = await register();
    const login = await post('/login', credentials);
    expect(login.status).to.equal(200);
    const { token } = await login.json();
    const bearer = { Authorization: 'Bearer ' + token };
    expect((await me(bearer)).status).to.equal(200);
    const logout = await post('/logout', {}, bearer);
    expect(logout.status).to.equal(200);
    expect(logout.headers.get('set-cookie')).to.include('Expires=Thu, 01 Jan 1970');
    expect((await me(bearer)).status).to.equal(401);
    expect((await me({ Cookie: cookie })).status).to.equal(200);
  });

  it('rejects expired sessions even with a valid JWT', async () => {
    const { user, cookie } = await register();
    await pool.execute('UPDATE sessions SET expires_at = UTC_TIMESTAMP() WHERE user_id = ?', [user.id]);
    expect((await me({ Cookie: cookie })).status).to.equal(401);
  });

  function notes(cookie, method = 'GET', path = '', body) {
    return fetch(new URL('/api/notes' + path, base), {
      method,
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  it('creates, lists, edits, reads and deletes a note', async () => {
    const { cookie } = await register();
    const created = await notes(cookie, 'POST', '', { title: ' Test ', content: '📚' });
    expect(created.status).to.equal(201);
    const { note } = await created.json();
    expect(note.title).to.equal('Test');
    expect(Date.parse(note.createdAt)).to.be.closeTo(Date.now(), 10000);
    expect(note.updatedAt).to.equal(note.createdAt);
    expect((await (await notes(cookie)).json()).notes).to.deep.equal([note]);
    const path = '/' + note.id;
    const updated = await notes(cookie, 'PUT', path, { title: 'Edit', content: 'New', updatedAt: note.updatedAt });
    expect(updated.status).to.equal(200);
    const { note: edited } = await updated.json();
    expect(edited.createdAt).to.equal(note.createdAt);
    expect(Date.parse(edited.updatedAt)).to.be.closeTo(Date.now(), 10000);
    const read = await notes(cookie, 'GET', path);
    expect((await read.json()).note).to.include({ title: 'Edit', content: 'New' });
    expect((await notes(cookie, 'DELETE', path)).status).to.equal(204);
    expect((await notes(cookie, 'GET', path)).status).to.equal(404);
  });

  it('isolates notes even when a request supplies another owner', async () => {
    const owner = await register();
    const other = await register(secondEmail);
    const create = await notes(owner.cookie, 'POST', '', { title: 'Private', userId: other.user.id });
    const { note } = await create.json();
    expect((await (await notes(other.cookie)).json()).notes).to.deep.equal([]);
    for (const method of ['GET', 'PUT', 'DELETE']) {
      const body = method === 'PUT' ? { title: 'Modified' } : undefined;
      expect((await notes(other.cookie, method, '/' + note.id, body)).status).to.equal(404);
    }
    expect((await (await notes(owner.cookie)).json()).notes).to.deep.equal([note]);
  });

  it('requires authentication and validates IDs, note types and lengths', async () => {
    expect((await notes('')).status).to.equal(401);
    const { cookie } = await register();
    for (const body of [{}, { title: ' ' }, { title: 2 }, { content: 'x'.repeat(50001) }]) {
      expect((await notes(cookie, 'POST', '', body)).status).to.equal(400);
    }
    expect((await notes(cookie, 'GET', '/0')).status).to.equal(400);
    expect((await notes(cookie, 'GET', '/18446744073709551616')).status).to.equal(400);
  });

  it('allows a single writer per revision and rejects empty rich text', async () => {
    const { cookie } = await register();
    const empty = '<!--noteflow:rich-v1--><p><strong>&nbsp;</strong><br></p>';
    expect((await notes(cookie, 'POST', '', { content: empty })).status).to.equal(400);
    const { note } = await (await notes(cookie, 'POST', '', { title: 'Original' })).json();
    const path = '/' + note.id;
    expect((await notes(cookie, 'PUT', path, { title: 'Missing' })).status).to.equal(409);
    const responses = await Promise.all(['A', 'B'].map(title =>
      notes(cookie, 'PUT', path, { title, updatedAt: note.updatedAt })));
    expect(responses.map(r => r.status).sort()).to.deep.equal([200, 409]);
    const winner = await responses.find(r => r.ok).json();
    expect(winner.note.updatedAt).not.to.equal(note.updatedAt);
    expect(await (await notes(cookie, 'GET', path)).json()).to.deep.equal(winner);
  });

  it('reports unavailable MySQL during shutdown and recovers', async () => {
    const health = () => fetch(new URL('/api/health', base));
    const query = pool.query;
    const execute = pool.execute;
    try {
      pool.query = pool.execute = async () => { throw Object.assign(new Error(), { code: 'ER_SERVER_SHUTDOWN' }); };
      expect((await health()).status).to.equal(503);
      expect((await post('/login', credentials)).status).to.equal(503);
    } finally {
      pool.query = query;
      pool.execute = execute;
    }
    expect((await health()).status).to.equal(200);
  });

  it('expires and consumes reset links, revoking existing sessions', async function () {
    this.timeout(30000);
    const { cookie } = await register();
    const original = nodemailer.createTransport;
    const originalOrigin = process.env.CLIENT_ORIGIN;
    let token;
    try {
      process.env.SMTP_URL = 'smtp://localhost';
      process.env.MAIL_FROM = 'sender@example.test';
      process.env.CLIENT_ORIGIN = 'http://example.test';
      expect((await post('/forgot', { email })).status).to.equal(503);
      process.env.CLIENT_ORIGIN = 'https://example.test';
      process.env.SMTP_URL = 'smtp://mail.example.test:587?ignoreTLS=true';
      let transport;
      nodemailer.createTransport = options => {
        transport = options;
        return {
          sendMail: async message => { token = message.text.split('#reset=')[1]; },
        };
      };
      const request = () => post('/forgot', { email });
      const change = () => post('/reset', { token, password: 'replacement' });
      const unknown = await post('/forgot', { email: secondEmail });
      expect(await (await request()).json()).to.deep.equal(await unknown.json());
      expect(transport).to.deep.equal({ host: 'mail.example.test', port: 587, secure: false, requireTLS: true });
      const mailPassword = randomUUID() + '@';
      process.env.SMTP_URL = 'smtps://user:' + encodeURIComponent(mailPassword) + '@mail.example.test';
      await pool.query('UPDATE password_resets SET expires_at = UTC_TIMESTAMP() WHERE user_id IN (SELECT id FROM users WHERE email = ?)', [email]);
      expect((await change()).status).to.equal(400);
      await request();
      expect(transport).to.include({ secure: true, port: 465 });
      expect(transport.auth).to.deep.equal({ user: 'user', pass: mailPassword });
      expect((await change()).status).to.equal(204);
      expect((await change()).status).to.equal(400);
      expect((await me({ Cookie: cookie })).status).to.equal(401);
      expect((await post('/login', credentials)).status).to.equal(401);
      expect((await post('/login', { email, password: 'replacement' })).status).to.equal(200);
    } finally {
      if (originalOrigin === undefined) delete process.env.CLIENT_ORIGIN;
      else process.env.CLIENT_ORIGIN = originalOrigin;
      nodemailer.createTransport = original;
    }
  });

  for (const provider of ['google', 'github']) {
    it('checks consent, state and verified identity for ' + provider, async () => {
      const key = provider.toUpperCase();
      process.env[key + '_CLIENT_ID'] = 'test-id';
      process.env[key + '_CLIENT_SECRET'] = 'test-secret';
      const path = '/oauth/' + provider;
      const original = globalThis.fetch;
      let verified = false;
      globalThis.fetch = async (url, options) => {
        if (String(url).startsWith(base)) return original(url, options);
        if (url.endsWith('token')) return Response.json({ access_token: 'fake' });
        if (url.endsWith('emails')) return Response.json([{ verified, primary: true, email }]);
        return Response.json({ sub: 'subject', id: 12, email, email_verified: verified });
      };
      async function complete(mode, badState = false) {
        const start = await post(path, { mode, agreedToTerms: true });
        const Cookie = start.headers.get('set-cookie').split(';')[0];
        const params = new URL((await start.json()).url).searchParams;
        expect(params.get('code_challenge_method')).to.equal('S256');
        const state = badState ? 'wrong' : params.get('state');
        return original(base + path + '/callback?code=test&state=' + state, { headers: { Cookie }, redirect: 'manual' });
      }
      try {
        expect((await post(path, { mode: 'signup' })).status).to.equal(400);
        expect((await complete('signup', true)).headers.get('location')).to.include('failed');
        expect((await complete('signup')).headers.get('location')).to.include('failed');
        verified = true;
        expect((await complete('login')).headers.get('location')).to.include('failed');
        for (const mode of ['signup', 'login']) {
          const response = await complete(mode);
          expect(response.headers.get('location')).to.include('/dashboard');
          const Cookie = response.headers.getSetCookie().find(value => value.startsWith('token=')).split(';')[0];
          expect((await me({ Cookie })).status).to.equal(200);
        }
      } finally {
        globalThis.fetch = original;
      }
    });
  }
});
