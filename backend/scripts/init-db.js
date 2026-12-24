require('dotenv').config();
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { pool } = require('../src/config/db');

async function initialize() {
  const schema = readFileSync(join(__dirname, '../schema.sql'), 'utf8');
  for (const statement of schema.split(';')) {
    if (statement.trim()) await pool.query(statement);
  }
  console.log('NotesFlow tables are ready.');
}

initialize()
  .catch((error) => {
    console.error('Could not initialize MySQL:', error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
