const express = require('express');
const { validateCredentials, register, login, logout, getMe } = require('../controllers/authController');
const { protect } = require('../middleware/auth');

const { rateLimit } = require('express-rate-limit');
const recovery = require('../controllers/recovery');
const oauth = require('../controllers/oauth');
const router = express.Router();
const limit = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 20,
  message: { message: 'Too many attempts. Try again later.' },
});

router.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.post('/register', validateCredentials, register);
router.post('/login', validateCredentials, login);
router.post('/logout', logout);
router.get('/me', protect, getMe);

router.get('/options', (_req, res) => {
  res.json({ providers: oauth.available(), reset: recovery.enabled() });
});
router.post('/forgot', limit, recovery.requestReset);
router.post('/reset', limit, recovery.reset);
router.post('/oauth/:provider', limit, oauth.start);
router.get('/oauth/:provider/callback', oauth.callback);

module.exports = router;
