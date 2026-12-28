const { randomBytes, createHash } = require('node:crypto');
const bcrypt = require('bcryptjs');
const nodemailer = require('nodemailer');
const { pool, transaction } = require('../config/db');
const { ApiError } = require('../middleware/errors');
const User = require('../models/User');
const { validEmail } = require('./authController');

function localDevelopment(url) {
  return process.env.NODE_ENV !== 'production' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
}

function smtpOptions() {
  const value = process.env.SMTP_URL;
  if (!value || !URL.canParse(value)) return null;
  const url = new URL(value);
  if (!url.hostname || !['smtp:', 'smtps:'].includes(url.protocol)) return null;
  const secure = url.protocol === 'smtps:';
  const options = {
    host: url.hostname,
    port: Number(url.port) || (secure ? 465 : 587),
    secure,
    requireTLS: !secure && !localDevelopment(url),
  };
  if (url.username) {
    options.auth = { user: decodeURIComponent(url.username), pass: decodeURIComponent(url.password) };
  }
  return options;
}

function recoveryOrigin() {
  const origin = process.env.CLIENT_ORIGIN;
  if (!origin || !URL.canParse(origin)) return null;
  const url = new URL(origin);
  if (url.origin !== origin) return null;
  if (url.protocol === 'https:' || (localDevelopment(url) && url.protocol === 'http:')) return origin;
  return null;
}

const enabled = () => Boolean(smtpOptions() && process.env.MAIL_FROM && recoveryOrigin());
const digest = token => createHash('sha256').update(token).digest();

async function requestReset(req, res) {
  if (!enabled()) throw new ApiError(503, 'Email recovery unavailable.');
  const email = req.body?.email;
  if (typeof email !== 'string' || !validEmail(email.trim())) {
    throw new ApiError(400, 'Enter a valid email address.');
  }
  const user = await User.findByEmail(email.trim().toLowerCase());
  if (user) {
    const token = randomBytes(32).toString('hex');
    await pool.execute(
      `INSERT INTO password_resets (user_id, token_hash, expires_at)
       VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL 15 MINUTE)
       ON DUPLICATE KEY UPDATE token_hash = ?, expires_at = UTC_TIMESTAMP() + INTERVAL 15 MINUTE`,
      [user.id, digest(token), digest(token)]
    );
    const origin = recoveryOrigin();
    try {
      await nodemailer.createTransport(smtpOptions()).sendMail({
        from: process.env.MAIL_FROM, to: { address: user.email, name: '' },
        subject: 'Reset your NotesFlow password',
        text: 'Open this link within 15 minutes to change your password: ' + origin + '/reset#reset=' + token,
      });
    } catch {
      await pool.execute('DELETE FROM password_resets WHERE token_hash = ?', [digest(token)]);
      throw new ApiError(503, 'Email recovery unavailable.');
    }
  }
  res.json({ message: 'If the account exists, check your email for a reset link.' });
}

async function reset(req, res) {
  const { password, token } = req.body ?? {};
  const invalid = new ApiError(400, 'Invalid or expired reset link.');
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw invalid;
  if (typeof password !== 'string' || password.length < 8 || bcrypt.truncates(password)) {
    throw new ApiError(400, 'Use at least 8 characters and at most 72 bytes.');
  }
  const hash = await bcrypt.hash(password, 12);
  await transaction(async connection => {
    const [[row]] = await connection.execute(
      'SELECT user_id FROM password_resets WHERE token_hash = ? AND expires_at > UTC_TIMESTAMP() FOR UPDATE',
      [digest(token)]
    );
    if (!row) throw invalid;
    await connection.execute('UPDATE users SET password_hash = ? WHERE id = ?', [hash, row.user_id]);
    await connection.execute('DELETE FROM sessions WHERE user_id = ?', [row.user_id]);
    await connection.execute('DELETE FROM password_resets WHERE user_id = ?', [row.user_id]);
    req.userId = row.user_id;
  });
  req.log.info({ event: 'auth.password_changed', userId: req.userId }, 'Password changed');
  res.sendStatus(204);
}

module.exports = { enabled, requestReset, reset };
