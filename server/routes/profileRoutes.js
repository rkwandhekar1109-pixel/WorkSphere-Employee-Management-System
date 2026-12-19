const express = require('express');
const {
  getProfile,
  updateProfile,
  uploadMyAvatar,
  removeMyAvatar,
} = require('../controllers/profileController');
const { protect } = require('../middleware/authMiddleware');
const validateRequest = require('../middleware/validateMiddleware');
const { updateProfileValidator } = require('../validators/employeeValidators');
const { uploadAvatarMiddleware } = require('../utils/avatarUpload');

const router = express.Router();

router.use(protect);

router.get('/', getProfile);
router.put('/', updateProfileValidator, validateRequest, updateProfile);
router.post('/avatar', uploadAvatarMiddleware, uploadMyAvatar);
router.delete('/avatar', removeMyAvatar);

module.exports = router;
