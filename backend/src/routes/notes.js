const express = require('express');
const { protect } = require('../middleware/auth');
const controller = require('../controllers/noteController');
const { ApiError } = require('../middleware/errors');

const router = express.Router();
router.use(protect);
router.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.param('id', (_req, res, next, id) => {
  if (!/^[1-9]\d{0,19}$/.test(id) || BigInt(id) > 18446744073709551615n) {
    return next(new ApiError(400, 'Invalid note ID.'));
  }
  next();
});

router.route('/').get(controller.list).post(controller.save);
router.route('/:id').get(controller.get).put(controller.save).delete(controller.remove);

module.exports = router;
