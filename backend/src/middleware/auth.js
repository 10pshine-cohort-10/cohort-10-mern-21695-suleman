const User = require('../models/User');
const { readSession } = require('../utils/token');

async function protect(req, res, next) {
  const session = readSession(req);
  const user = session && await User.findBySession(session.id, session.jti);
  if (!user) {
    return res.status(401).json({ success: false, message: 'Please log in to continue.' });
  }

  req.user = user;
  req.userId = user.id;
  next();
}

module.exports = { protect };
