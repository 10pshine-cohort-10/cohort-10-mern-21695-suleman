const { InvalidNote } = require('../services/noteService');

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function publicError(error) {
  if (error instanceof ApiError) return error;
  if (error instanceof InvalidNote) return new ApiError(400, error.message);
  switch (error.type) {
    case 'entity.parse.failed':
    case 'request.size.invalid':
      return new ApiError(400, 'Invalid request body.');
    case 'entity.too.large':
      return new ApiError(413, 'Request too large. Reduce the amount of text and try again.');
    case 'charset.unsupported':
    case 'encoding.unsupported':
      return new ApiError(415, 'Unsupported request encoding.');
  }
  if (['ECONNREFUSED', 'ETIMEDOUT', 'ECONNRESET', 'EPIPE', 'ER_SERVER_SHUTDOWN',
    'ER_SERVER_ISNT_AVAILABLE', 'PROTOCOL_CONNECTION_LOST', 'PROTOCOL_SEQUENCE_TIMEOUT'].includes(error.code)) {
    return new ApiError(503, 'Service temporarily unavailable. Please try again shortly.');
  }
  return new ApiError(500, 'Request failed. Please try again.');
}

function handleError(error, req, res, _next) {
  const { status, message } = publicError(error);
  // Driver and JSON parser messages can include SQL values or raw input.
  const details = { event: 'http.exception', status, userId: req.userId };
  if (status >= 500) {
    req.log.error({ ...details, code: error.code || 'INTERNAL_ERROR' }, 'Server exception');
  } else {
    req.log.warn(details, message);
  }
  if (res.headersSent) return res.destroy();
  res.status(status).json({ success: false, message });
}

module.exports = { ApiError, handleError };
