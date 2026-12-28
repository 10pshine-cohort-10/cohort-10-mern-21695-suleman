const mysql = require('mysql2/promise');
const { readFileSync } = require('node:fs');

const pool = mysql.createPool({
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_PORT || 3306),
  database: process.env.MYSQL_DATABASE || 'notesflow',
  user: process.env.MYSQL_USER || 'notesflow',
  password: process.env.MYSQL_PASSWORD,
  serverPublicKey: process.env.MYSQL_PUBLIC_KEY_PATH
    ? readFileSync(process.env.MYSQL_PUBLIC_KEY_PATH)
    : undefined,
  charset: 'utf8mb4',
  timezone: 'Z',
});

async function transaction(work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { pool, transaction };
