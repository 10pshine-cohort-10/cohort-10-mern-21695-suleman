require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { pool } = require('./config/db');
const authRoutes = require('./routes/auth');
const noteRoutes = require('./routes/notes');

const app = express();
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

app.use(cors({ origin: clientOrigin, credentials: true }));
app.use(express.json({ limit: '512kb' }));
app.use(cookieParser());
app.use('/api/auth', authRoutes);
app.use('/api/notes', noteRoutes);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Route not found.' });
});

app.use((err, _req, res, _next) => {
  console.error('Request failed:', err.code || err.name);
  const status = err.status || 500;
  res.status(status).json({
    success: false,
    message: status === 400 ? 'Invalid request body.' : 'Request failed. Please try again.',
  });
});

async function start() {
  if (!process.env.JWT_SECRET) throw new Error('Set JWT_SECRET in backend/.env.');
  await pool.query('SELECT 1 FROM users JOIN sessions ON sessions.user_id = users.id LIMIT 0');
  const port = process.env.PORT || 5000;
  app.listen(port, () => console.log(`Server running on port ${port}`));
}

if (require.main === module) {
  start().catch(async (error) => {
    console.error('Unable to start NotesFlow:', error.message);
    await pool.end();
    process.exitCode = 1;
  });
}

module.exports = app;
