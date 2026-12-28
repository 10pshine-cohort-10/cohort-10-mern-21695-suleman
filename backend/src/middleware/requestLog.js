const { randomUUID } = require('node:crypto');
const logger = require('../config/logger');

// Use fixed route names so query strings and arbitrary URL segments stay private.
function routeName(path) {
  if (/^\/api\/notes\/\d+\/?$/.test(path)) return '/api/notes/:id';
  if (/^\/api\/(health|notes|auth\/(login|logout|register|me|options|forgot|reset|oauth\/(google|github)(\/callback)?))\/?$/.test(path)) return path;
  return 'unmatched';
}

function requestLog(req, res, next) {
  const requestId = randomUUID();
  const start = performance.now();
  req.log = logger.child({ requestId, method: req.method, route: routeName(req.path) });
  res.set('X-Request-Id', requestId);
  req.log.info({ event: 'http.request' }, 'Request received');

  res.once('close', () => {
    const finished = res.writableFinished;
    const status = res.statusCode;
    const details = {
      event: finished ? 'http.response' : 'http.aborted',
      status: finished ? status : undefined,
      durationMs: Math.round(performance.now() - start),
      userId: req.userId,
    };
    if (!finished) req.log.warn(details, 'Connection closed early');
    else if (status >= 500) req.log.error(details, 'Request failed');
    else if (status >= 400) req.log.warn(details, 'Request rejected');
    else req.log.info(details, 'Response sent');
  });
  next();
}

module.exports = requestLog;
