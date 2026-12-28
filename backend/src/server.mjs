import { once } from 'node:events';
import app from './index.js';
import logger from './config/logger.js';
import { pool } from './config/db.js';

export async function start({ port = process.env.PORT || 5000, host } = {}) {
  if (!process.env.JWT_SECRET) throw new Error('Missing JWT_SECRET');
  await pool.query('SELECT 1 FROM users JOIN sessions ON sessions.user_id = users.id LIMIT 0');
  logger.info({ event: 'database.connected' }, 'MySQL ready');
  const server = app.listen(port, host);
  await once(server, 'listening');
  logger.info({ event: 'server.started', port: server.address().port }, 'API listening');
  return server;
}

if (import.meta.main) {
  try {
    await start();
  } catch (error) {
    logger.fatal({ event: 'server.failed', code: error.code || 'STARTUP_ERROR' },
      process.env.JWT_SECRET ? 'Unable to start NotesFlow' : 'Set JWT_SECRET in backend/.env.');
    await pool.end();
    process.exitCode = 1;
  }
}
