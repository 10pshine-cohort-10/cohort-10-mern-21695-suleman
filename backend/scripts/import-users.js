require('dotenv').config();
const { createReadStream } = require('node:fs');
const { createInterface } = require('node:readline');
const { transaction, pool } = require('../src/config/db');
const User = require('../src/models/User');

function mongoDate(value) {
  if (!value) return null;
  const date = new Date(value.$date ?? value);
  if (Number.isNaN(date.getTime())) throw new Error('Invalid timestamp');
  return date;
}

async function importUsers(connection) {
  const path = process.argv[2];
  if (!path) throw new Error('Provide a path to a mongoexport users file.');
  const lines = createInterface({ input: createReadStream(path), crlfDelay: Infinity });
  let imported = 0;
  let lineNumber = 0;
  for await (const line of lines) {
    lineNumber++;
    if (!line.trim()) continue;
    try {
      const source = JSON.parse(line);
      const id = source._id?.$oid ?? source._id;
      const email = source.email.trim().toLowerCase();
      if (!/^[a-f0-9]{24}$/i.test(id) || !email ||
          !/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(source.password)) {
        throw new Error('Invalid user');
      }

      const [existing] = await connection.execute('SELECT email FROM users WHERE id = ?', [id]);
      if (existing[0]?.email === email) continue;
      await User.insert(connection, {
        id, email,
        firstName: source.firstName ?? '',
        lastName: source.lastName ?? '',
        createdAt: mongoDate(source.createdAt),
        updatedAt: mongoDate(source.updatedAt),
      }, source.password);
      imported++;
    } catch (error) {
      throw new Error('Check user at line ' + lineNumber + ' (' + (error.code || error.name) + ').');
    }
  }
  return imported;
}

transaction(importUsers)
  .then(count => console.log('Imported users:', count))
  .catch(error => {
    console.error('Import failed:', error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
