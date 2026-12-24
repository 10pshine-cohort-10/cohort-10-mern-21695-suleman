const express = require('express');
const { validateCredentials, register, login, logout, getMe } = require('../controllers/authController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.post('/register', validateCredentials, register);
router.post('/login', validateCredentials, login);
router.post('/logout', logout);
router.get('/me', protect, getMe);

module.exports = router;
