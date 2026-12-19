const User = require('../models/User');
const Employee = require('../models/Employee');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { normalizeToUTCDate } = require('../utils/dateUtils');
const { normalizeIndianMobile } = require('../utils/phoneUtils');
const { saveAvatarFile, deleteAvatarFile } = require('../utils/avatarUpload');

const formatUserResponse = (user, employee) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  username: user.username || '',
  verifiedEmail: user.verifiedEmail || '',
  emailVerified: Boolean(user.emailVerified),
  isGeneratedLogin: Boolean(user.isGeneratedLogin),
  mobile: user.mobile || '',
  avatarUrl: user.avatarUrl || employee?.avatarUrl || '',
  role: user.role,
  isActive: user.isActive,
  forcePasswordChange: Boolean(user.forcePasswordChange),
  lastLoginAt: user.lastLoginAt,
  createdAt: user.createdAt,
});

// @desc    Get current user's profile
// @route   GET /api/profile
// @access  Private
const getProfile = asyncHandler(async (req, res) => {
  const employee = await Employee.findOne({ user: req.user._id })
    .populate('department', 'name code description')
    .select('-__v');

  return sendSuccess(res, 200, 'Profile retrieved successfully.', {
    user: formatUserResponse(req.user, employee),
    employee: employee || null,
  });
});

// @desc    Update permitted personal profile fields ONLY (never role or privileged fields)
// @route   PUT /api/profile
// @access  Private
const updateProfile = asyncHandler(async (req, res) => {
  const { fullName, phone, address, dateOfBirth, emergencyContact, bio } = req.body;

  const employee = await Employee.findOne({ user: req.user._id });

  if (employee) {
    if (fullName !== undefined) employee.fullName = fullName.trim();
    if (phone !== undefined) employee.phone = phone.trim();
    if (address !== undefined) employee.address = address.trim();
    if (dateOfBirth !== undefined) {
      if (dateOfBirth === '' || dateOfBirth === null) {
        employee.dateOfBirth = null;
      } else {
        const parsedDob = normalizeToUTCDate(dateOfBirth);
        if (!parsedDob) throw new ApiError(400, 'Invalid date of birth.');
        employee.dateOfBirth = parsedDob;
      }
    }
    if (emergencyContact !== undefined) employee.emergencyContact = emergencyContact.trim();
    if (bio !== undefined) employee.bio = bio.trim();

    await employee.save();
  }

  const userUpdates = {};
  if (fullName !== undefined) userUpdates.name = fullName.trim();
  if (phone !== undefined && phone.trim()) {
    const parsedMobile = normalizeIndianMobile(phone);
    if (parsedMobile) {
      const mobileConflict = await User.findOne({ mobile: parsedMobile, _id: { $ne: req.user._id } });
      if (mobileConflict) {
        throw new ApiError(409, 'An account with this mobile number already exists.');
      }
      userUpdates.mobile = parsedMobile;
    }
  }

  const user = await User.findById(req.user._id).select('+password');
  if (!user) throw new ApiError(404, 'User not found.');

  // Only Admin/HR may update login email from Profile (requires currentPassword confirmation)
  if (req.body.adminEmail && req.user.role === 'admin') {
    const { currentPassword } = req.body;
    if (!currentPassword) {
      throw new ApiError(400, 'Current password is required to change your login email.');
    }
    const match = await user.comparePassword(currentPassword);
    if (!match) {
      throw new ApiError(401, 'Current password is incorrect.');
    }
    const nextEmail = String(req.body.adminEmail).trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(nextEmail)) {
      throw new ApiError(400, 'Please enter a valid email address.');
    }
    if (nextEmail !== user.email) {
      const exists = await User.findOne({ email: nextEmail, _id: { $ne: user._id } });
      if (exists) {
        throw new ApiError(409, 'This email address is already in use.');
      }
      userUpdates.email = nextEmail;
      userUpdates.emailVerified = false;
      userUpdates.isGeneratedLogin = false;
    }
  }

  if (Object.keys(userUpdates).length > 0) {
    await User.findByIdAndUpdate(req.user._id, userUpdates);
  }

  const refreshedUser = await User.findById(req.user._id).select('-password');
  const refreshedEmployee = await Employee.findOne({ user: req.user._id }).populate(
    'department',
    'name code description'
  );

  return sendSuccess(res, 200, 'Profile updated successfully.', {
    user: formatUserResponse(refreshedUser, refreshedEmployee),
    employee: refreshedEmployee || null,
  });
});

// @desc    Upload or replace own profile picture (JPG, JPEG, PNG, WEBP, max 5MB)
// @route   POST /api/profile/avatar
// @access  Private
const uploadMyAvatar = asyncHandler(async (req, res) => {
  const avatarUrl = saveAvatarFile(req.file);

  const oldUrl = req.user.avatarUrl || '';
  await User.findByIdAndUpdate(req.user._id, { avatarUrl });
  const employee = await Employee.findOneAndUpdate(
    { user: req.user._id },
    { avatarUrl },
    { new: true }
  ).populate('department', 'name code description');

  if (oldUrl && oldUrl !== avatarUrl) {
    deleteAvatarFile(oldUrl);
  }

  const refreshedUser = await User.findById(req.user._id).select('-password');

  return sendSuccess(res, 200, 'Profile picture updated successfully.', {
    avatarUrl,
    user: formatUserResponse(refreshedUser, employee),
    employee: employee || null,
  });
});

// @desc    Remove own profile picture
// @route   DELETE /api/profile/avatar
// @access  Private
const removeMyAvatar = asyncHandler(async (req, res) => {
  const oldUrl = req.user.avatarUrl || '';
  await User.findByIdAndUpdate(req.user._id, { avatarUrl: '' });
  const employee = await Employee.findOneAndUpdate(
    { user: req.user._id },
    { avatarUrl: '' },
    { new: true }
  ).populate('department', 'name code description');

  if (oldUrl) {
    deleteAvatarFile(oldUrl);
  }

  const refreshedUser = await User.findById(req.user._id).select('-password');

  return sendSuccess(res, 200, 'Profile picture removed.', {
    avatarUrl: '',
    user: formatUserResponse(refreshedUser, employee),
    employee: employee || null,
  });
});

module.exports = { getProfile, updateProfile, uploadMyAvatar, removeMyAvatar };
