const { randomUUID } = require('node:crypto');
const bcrypt = require('bcryptjs');
const { transaction } = require('../config/db');
const User = require('../models/User');
const { createSession, sendTokenResponse, clearSession } = require('../utils/token');

function validateCredentials(req, res, next) {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string' || !password) {
    return res.status(400).json({ success: false, message: 'Email and password are required.' });
  }

  req.body.email = email.trim().toLowerCase();
  if (req.body.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(req.body.email)) {
    return res.status(400).json({ success: false, message: 'Please enter a valid email.' });
  }
  next();
}

async function register(req, res) {
  const { firstName = '', lastName = '', email, password } = req.body;
  if ([firstName, lastName].some(name => typeof name !== 'string' || name.trim().length > 100)) {
    return res.status(400).json({ success: false, message: 'Enter names of up to 100 characters each.' });
  }
  if (password.length < 8 || bcrypt.truncates(password)) {
    return res.status(400).json({
      success: false,
      message: 'Use at least 8 characters and at most 72 bytes for your password.',
    });
  }

  const user = { id: randomUUID(), firstName: firstName.trim(), lastName: lastName.trim(), email };
  const passwordHash = await bcrypt.hash(password, 12);
  try {
    const session = await transaction(async (connection) => {
      await User.insert(connection, user, passwordHash);
      return createSession(user.id, connection);
    });
    sendTokenResponse(res, 201, user, session);
  } catch (error) {
    if (error.code !== 'ER_DUP_ENTRY') throw error;
    res.status(409).json({ success: false, message: 'An account with that email already exists.' });
  }
}

async function login(req, res) {
  const { email, password } = req.body;
  const account = await User.findByEmail(email);
  if (!account || bcrypt.truncates(password) || !(await bcrypt.compare(password, account.passwordHash))) {
    return res.status(401).json({ success: false, message: 'Invalid email or password.' });
  }
  const { id, firstName, lastName } = account;
  const session = await createSession(id);
  sendTokenResponse(res, 200, { id, firstName, lastName, email }, session);
}

async function logout(req, res) {
  await clearSession(req, res);
  res.json({ success: true, message: 'Logged out successfully.' });
}

function getMe(req, res) {
  res.json({ success: true, user: req.user });
}

module.exports = { validateCredentials, register, login, logout, getMe };
