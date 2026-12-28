const { pool, transaction } = require('../config/db');

const fields = `CAST(id AS CHAR) AS id, title, content,
  created_at AS createdAt, updated_at AS updatedAt`;

async function list(userId) {
  const [rows] = await pool.execute(
    `SELECT ${fields} FROM notes WHERE user_id = ? ORDER BY updated_at DESC, notes.id DESC`,
    [userId]
  );
  return rows;
}

async function find(userId, id, connection = pool) {
  const [rows] = await connection.execute(
    `SELECT ${fields} FROM notes WHERE user_id = ? AND id = CAST(? AS UNSIGNED)`,
    [userId, id]
  );
  return rows[0];
}

function create(userId, { title, content }) {
  return transaction(async connection => {
    await connection.execute(
      `INSERT INTO notes (user_id, title, content, created_at, updated_at)
       VALUES (?, ?, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
      [userId, title, content]
    );
    const [[row]] = await connection.query('SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id');
    return find(userId, row.id, connection);
  });
}

class NoteConflict extends Error {}

function update(userId, id, { title, content, updatedAt }) {
  return transaction(async connection => {
    const [rows] = await connection.execute(
      'SELECT updated_at FROM notes WHERE user_id = ? AND id = CAST(? AS UNSIGNED) FOR UPDATE',
      [userId, id]
    );
    if (!rows.length) return undefined;
    if (rows[0].updated_at.toISOString() !== updatedAt) throw new NoteConflict();
    // Advance the revision even for two writes in the same millisecond.
    await connection.execute(
      `UPDATE notes SET title = ?, content = ?,
       updated_at = GREATEST(UTC_TIMESTAMP(3), updated_at + INTERVAL 1000 MICROSECOND)
       WHERE user_id = ? AND id = CAST(? AS UNSIGNED)`,
      [title, content, userId, id]
    );
    return find(userId, id, connection);
  });
}

async function remove(userId, id) {
  const [result] = await pool.execute(
    'DELETE FROM notes WHERE user_id = ? AND id = CAST(? AS UNSIGNED)',
    [userId, id]
  );
  return result.affectedRows === 1;
}

module.exports = { list, find, create, update, remove, NoteConflict };
