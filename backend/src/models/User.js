const { pool } = require('../config/db');

async function insert(connection, user, passwordHash) {
  await connection.execute(
    `INSERT INTO users (id, first_name, last_name, email, password_hash, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, COALESCE(?, UTC_TIMESTAMP(3)), COALESCE(?, UTC_TIMESTAMP(3)))`,
    [user.id, user.firstName, user.lastName, user.email, passwordHash,
      user.createdAt ?? null, user.updatedAt ?? null]
  );
}

async function findByEmail(email) {
  const [rows] = await pool.execute(
    `SELECT id, first_name AS firstName, last_name AS lastName, email, password_hash AS passwordHash
     FROM users WHERE email = ?`,
    [email]
  );
  return rows[0];
}

async function findBySession(userId, sessionId) {
  const [rows] = await pool.execute(
    `SELECT u.id, u.first_name AS firstName, u.last_name AS lastName, u.email
     FROM users u JOIN sessions s ON s.user_id = u.id
     WHERE u.id = ? AND s.id = ? AND s.expires_at > UTC_TIMESTAMP()`,
    [userId, sessionId]
  );
  return rows[0];
}

module.exports = { insert, findByEmail, findBySession };
