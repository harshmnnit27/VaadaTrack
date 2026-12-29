const router = require('express').Router();
const wrap = require('express-async-handler');
const { protect } = require('../middleware/auth');
const account = require('../controllers/accountController');

router.use(protect, (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
router.get('/', wrap(account.dashboard));
router.patch('/profile', wrap(account.updateProfile));
router.patch('/notifications', wrap(account.markRead));
router.put('/:kind/:id', wrap(account.setPreference));
router.delete('/:kind/:id', wrap(account.setPreference));

module.exports = router;
