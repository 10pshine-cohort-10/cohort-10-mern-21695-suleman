require('dotenv').config({ quiet: true });
const logger = require('./config/logger');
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

async function start() {
  if (!process.env.JWT_SECRET) throw new Error('Missing JWT_SECRET');
  await pool.query('SELECT 1 FROM users JOIN sessions ON sessions.user_id = users.id LIMIT 0');
  logger.info({ event: 'database.connected' }, 'MySQL ready');
  const port = process.env.PORT || 5000;
  await new Promise((resolve, reject) => {
    app.listen(port, error => error ? reject(error) : resolve());
  });
  logger.info({ event: 'server.started', port }, 'API listening');
}

async function run() {
  try {
    await start();
  } catch (error) {
    logger.fatal({ event: 'server.failed', code: error.code || 'STARTUP_ERROR' },
      process.env.JWT_SECRET ? 'Unable to start NotesFlow' : 'Set JWT_SECRET in backend/.env.');
    await pool.end();
    process.exitCode = 1;
  }
}

if (require.main === module) void run();

module.exports = app;
