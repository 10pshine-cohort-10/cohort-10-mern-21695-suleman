require('dotenv').config({ quiet: true });
const requestLog = require('./middleware/requestLog');
const { ApiError, handleError } = require('./middleware/errors');
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { pool } = require('./config/db');
const authRoutes = require('./routes/auth');
const noteRoutes = require('./routes/notes');

const app = express();
app.disable('x-powered-by');
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

app.use(requestLog);
app.use(cors({ origin: clientOrigin, credentials: true, exposedHeaders: ['X-Request-Id'] }));
app.use(express.json({ limit: '512kb' }));
app.use(cookieParser());
app.use('/api/auth', authRoutes);
app.use('/api/notes', noteRoutes);

app.get('/api/health', async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    await pool.query({ sql: 'SELECT 1', timeout: 3000 });
  } catch {
    throw new ApiError(503, 'Database unavailable.');
  }
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use((_req, _res, next) => next(new ApiError(404, 'Route not found.')));
app.use(handleError);

module.exports = app;
