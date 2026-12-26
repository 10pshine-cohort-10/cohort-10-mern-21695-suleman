const pino = require('pino');

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  base: { service: 'notesflow' },
  redact: {
    paths: [
      'req', 'res', 'headers', 'body', 'password', 'passwordHash', 'token',
      'email', 'content', 'title', 'cookie', 'authorization', 'sql', 'stack',
    ],
    remove: true,
  },
});

module.exports = logger;
