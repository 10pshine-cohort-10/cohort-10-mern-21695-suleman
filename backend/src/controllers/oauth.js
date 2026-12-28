const { randomBytes, randomUUID, createHash } = require('node:crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { transaction } = require('../config/db');
const { ApiError } = require('../middleware/errors');
const { cookieOptions, createSession } = require('../utils/token');
const User = require('../models/User');
const { validEmail } = require('./authController');

const providers = {
  google: {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    scope: 'openid email profile',
  },
  github: {
    authorize: 'https://github.com/login/oauth/authorize',
    token: 'https://github.com/login/oauth/access_token',
    scope: 'read:user user:email',
  },
};

function config(provider) {
  const key = provider.toUpperCase();
  return {
    client_id: process.env[key + '_CLIENT_ID'],
    client_secret: process.env[key + '_CLIENT_SECRET'],
    redirect_uri: (process.env.API_ORIGIN || 'http://localhost:5000') + '/api/auth/oauth/' + provider + '/callback',
  };
}

function available() {
  return Object.keys(providers).filter(name => Object.values(config(name)).every(Boolean));
}

function start(req, res) {
  const { provider } = req.params;
  const { mode, agreedToTerms } = req.body ?? {};
  if (!available().includes(provider)) throw new ApiError(404, 'Provider unavailable.');
  if (mode !== 'login' && !(mode === 'signup' && agreedToTerms === true)) {
    throw new ApiError(400, 'Accept the terms before signing up.');
  }
  const state = randomBytes(32).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  const flow = jwt.sign({ state, verifier, mode, provider }, process.env.JWT_SECRET,
    { audience: 'oauth', expiresIn: '10m' });
  const { client_id, redirect_uri } = config(provider);
  const query = new URLSearchParams({
    client_id, redirect_uri, state, scope: providers[provider].scope, response_type: 'code',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
  });
  res.cookie('oauth', flow, { ...cookieOptions, maxAge: 600000 })
    .json({ url: providers[provider].authorize + '?' + query });
}

async function json(url, options) {
  const response = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('Provider request failed');
  return response.json();
}

async function identity({ provider, verifier }, code) {
  const result = await json(providers[provider].token, {
    method: 'POST', headers: { Accept: 'application/json' },
    body: new URLSearchParams({ ...config(provider), code, code_verifier: verifier, grant_type: 'authorization_code' }),
  });
  if (!result.access_token) throw new Error('Authorization failed');
  const headers = { Authorization: 'Bearer ' + result.access_token, 'User-Agent': 'NotesFlow' };
  if (provider === 'google') {
    const user = await json('https://openidconnect.googleapis.com/v1/userinfo', { headers });
    return { subject: user.sub, email: user.email_verified === true && user.email, name: user.given_name };
  }
  const user = await json('https://api.github.com/user', { headers });
  const emails = await json('https://api.github.com/user/emails', { headers });
  const primary = emails.find(entry => entry.primary && entry.verified);
  return { subject: user.id && String(user.id), email: primary?.email, name: user.login };
}

async function signIn(flow, profile) {
  const { subject, email, name } = profile;
  if (!subject || typeof email !== 'string' || !validEmail(email)) throw new Error('Unverified account');
  const hash = flow.mode === 'signup' ? await bcrypt.hash(randomUUID(), 12) : null;
  return transaction(async connection => {
    let id;
    if (hash) {
      id = randomUUID();
      await User.insert(connection, {
        id, email: email.toLowerCase(), firstName: (name || '').slice(0, 100), lastName: '',
      }, hash);
      await connection.execute('INSERT INTO oauth_identities (provider, subject, user_id) VALUES (?, ?, ?)',
        [flow.provider, subject, id]);
    } else {
      const [[account]] = await connection.execute(
        'SELECT user_id FROM oauth_identities WHERE provider = ? AND subject = ?', [flow.provider, subject]);
      if (!account) throw new Error('Account not linked');
      id = account.user_id;
    }
    return createSession(id, connection);
  });
}

async function callback(req, res) {
  const origin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
  res.clearCookie('oauth', cookieOptions);
  res.set('Referrer-Policy', 'no-referrer');
  try {
    const flow = jwt.verify(req.cookies.oauth, process.env.JWT_SECRET, { audience: 'oauth', algorithms: ['HS256'] });
    if (flow.provider !== req.params.provider || flow.state !== req.query.state || typeof req.query.code !== 'string') {
      throw new Error('Invalid callback');
    }
    const session = await signIn(flow, await identity(flow, req.query.code));
    res.cookie('token', session.token, { ...cookieOptions, expires: session.expires }).redirect(origin + '/dashboard');
  } catch {
    req.log.warn({ event: 'auth.oauth_failed' }, 'Provider sign-in failed');
    res.redirect(origin + '/login?oauth=failed');
  }
}

module.exports = { available, start, callback };
