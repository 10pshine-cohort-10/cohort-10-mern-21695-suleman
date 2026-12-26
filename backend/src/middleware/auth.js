const User = require('../models/User');
const { ApiError } = require('./errors');
const { readSession } = require('../utils/token');

async function protect(req, res, next) {
  const session = readSession(req);
  const user = session && await User.findBySession(session.id, session.jti);
  if (!user) {
    throw new ApiError(401, 'Please log in to continue.');
  }

  req.user = user;
  req.userId = user.id;
  next();
}

module.exports = { protect };
