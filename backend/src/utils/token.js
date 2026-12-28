const { randomUUID } = require('node:crypto');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
};

function readSession(req) {
  const token = req.cookies.token || req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return null;
  try {
    const claims = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (typeof claims.id !== 'string' || typeof claims.jti !== 'string') return null;
    return claims;
  } catch {
    return null;
  }
}

async function createSession(userId, connection = pool) {
  const sessionId = randomUUID();
  const token = jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    jwtid: sessionId,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
  const expires = new Date(jwt.decode(token).exp * 1000);
  // Keep expiry cleanup outside the registration transaction.
  if (connection === pool) {
    await pool.execute('DELETE FROM sessions WHERE expires_at <= UTC_TIMESTAMP() LIMIT 100');
  }
  await connection.execute(
    'INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)',
    [sessionId, userId, expires]
  );
  return { token, expires };
}

function sendTokenResponse(res, status, user, session) {
  res.status(status)
    .cookie('token', session.token, { ...cookieOptions, expires: session.expires })
    .json({ success: true, token: session.token, user });
}

async function clearSession(req, res) {
  const session = readSession(req);
  if (session) {
    await pool.execute('DELETE FROM sessions WHERE id = ? AND user_id = ?', [session.jti, session.id]);
  }
  res.clearCookie('token', cookieOptions);
  return session?.id;
}

module.exports = { cookieOptions, readSession, createSession, sendTokenResponse, clearSession };
