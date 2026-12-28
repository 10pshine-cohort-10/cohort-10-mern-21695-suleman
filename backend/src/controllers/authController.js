const { randomUUID } = require('node:crypto');
const { ApiError } = require('../middleware/errors');
const bcrypt = require('bcryptjs');
const { transaction } = require('../config/db');
const User = require('../models/User');
const { createSession, sendTokenResponse, clearSession } = require('../utils/token');

function validEmail(email) {
  if (email.length > 254 || /\s/.test(email)) return false;
  const parts = email.split('@');
  if (parts.length !== 2 || !parts[0]) return false;
  const labels = parts[1].split('.');
  return labels.length > 1 && labels.every(label => label.length > 0);
}

function validateCredentials(req, res, next) {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string' || !password) {
    throw new ApiError(400, 'Email and password are required.');
  }

  req.body.email = email.trim().toLowerCase();
  if (!validEmail(req.body.email)) {
    throw new ApiError(400, 'Please enter a valid email.');
  }
  next();
}

async function register(req, res) {
  const { firstName = '', lastName = '', email, password } = req.body;
  if ([firstName, lastName].some(name => typeof name !== 'string' || name.trim().length > 100)) {
    throw new ApiError(400, 'Enter names of up to 100 characters each.');
  }
  if (password.length < 8 || bcrypt.truncates(password)) {
    throw new ApiError(400, 'Use at least 8 characters and at most 72 bytes for your password.');
  }

  const user = { id: randomUUID(), firstName: firstName.trim(), lastName: lastName.trim(), email };
  const passwordHash = await bcrypt.hash(password, 12);
  try {
    const session = await transaction(async (connection) => {
      await User.insert(connection, user, passwordHash);
      return createSession(user.id, connection);
    });
    req.userId = user.id;
    req.log.info({ event: 'auth.registered', userId: user.id }, 'Account created');
    sendTokenResponse(res, 201, user, session);
  } catch (error) {
    if (error.code !== 'ER_DUP_ENTRY') throw error;
    throw new ApiError(409, 'An account with that email already exists.');
  }
}

async function login(req, res) {
  const { email, password } = req.body;
  const account = await User.findByEmail(email);
  if (!account || bcrypt.truncates(password) || !(await bcrypt.compare(password, account.passwordHash))) {
    req.log.warn({ event: 'auth.login_failed' }, 'Login rejected');
    throw new ApiError(401, 'Invalid email or password.');
  }
  const { id, firstName, lastName } = account;
  const session = await createSession(id);
  req.userId = id;
  req.log.info({ event: 'auth.login', userId: id }, 'Signed in');
  sendTokenResponse(res, 200, { id, firstName, lastName, email }, session);
}

async function logout(req, res) {
  req.userId = await clearSession(req, res);
  req.log.info({ event: 'auth.logout', userId: req.userId }, 'Signed out');
  res.json({ success: true, message: 'Logged out successfully.' });
}

function getMe(req, res) {
  res.json({ success: true, user: req.user });
}

module.exports = { validEmail, validateCredentials, register, login, logout, getMe };
