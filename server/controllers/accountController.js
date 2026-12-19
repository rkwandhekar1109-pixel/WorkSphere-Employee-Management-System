const crypto = require('crypto');
const User = require('../models/User');
const Employee = require('../models/Employee');
const RevokedToken = require('../models/RevokedToken');
const PasswordResetOtp = require('../models/PasswordResetOtp');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { resetFailedAttempts } = require('../utils/loginRateLimit');

/**
 * Generates a cryptographically strong random temporary password (14 chars, mixed classes).
 */
const generateStrongTempPassword = () => {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*';
  const all = upper + lower + digits + symbols;

  const chars = [
    upper[crypto.randomInt(0, upper.length)],
    lower[crypto.randomInt(0, lower.length)],
    digits[crypto.randomInt(0, digits.length)],
    symbols[crypto.randomInt(0, symbols.length)],
  ];

  for (let i = chars.length; i < 14; i += 1) {
    chars.push(all[crypto.randomInt(0, all.length)]);
  }

  // Fisher-Yates shuffle with crypto RNG
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
};

// @desc    List all employee accounts for Admin Credential Management (NEVER exposes passwords)
// @route   GET /api/accounts
// @access  Private/Admin
const listEmployeeAccounts = asyncHandler(async (req, res) => {
  const { search = '', status = '' } = req.query;

  const employees = await Employee.find()
    .populate('department', 'name code')
    .populate('user', 'name email username verifiedEmail emailVerified isGeneratedLogin mobile role isActive forcePasswordChange lastLoginAt avatarUrl passwordChangedAt')
    .sort({ employeeId: 1 })
    .lean();

  let items = employees
    .filter((emp) => emp.user)
    .map((emp) => ({
      userId: emp.user._id,
      employeeDocId: emp._id,
      employeeId: emp.employeeId,
      fullName: emp.fullName,
      designation: emp.designation,
      department: emp.department || null,
      avatarUrl: emp.avatarUrl || emp.user.avatarUrl || '',
      loginEmail: emp.user.email,
      username: emp.user.username || '',
      verifiedEmail: emp.user.verifiedEmail || '',
      emailVerified: Boolean(emp.user.emailVerified),
      isGeneratedLogin: Boolean(emp.user.isGeneratedLogin),
      mobile: emp.user.mobile || emp.phone || '',
      isActive: Boolean(emp.user.isActive),
      forcePasswordChange: Boolean(emp.user.forcePasswordChange),
      employmentStatus: emp.employmentStatus,
      lastLoginAt: emp.user.lastLoginAt || null,
      passwordChangedAt: emp.user.passwordChangedAt || null,
    }));

  if (status === 'active') items = items.filter((i) => i.isActive);
  if (status === 'inactive') items = items.filter((i) => !i.isActive);
  if (status === 'pending_change') items = items.filter((i) => i.forcePasswordChange);

  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    items = items.filter(
      (i) =>
        i.fullName.toLowerCase().includes(q) ||
        i.employeeId.toLowerCase().includes(q) ||
        i.loginEmail.toLowerCase().includes(q) ||
        i.username.toLowerCase().includes(q) ||
        i.verifiedEmail.toLowerCase().includes(q)
    );
  }

  return sendSuccess(res, 200, 'Employee accounts retrieved.', {
    items,
    summary: {
      total: items.length,
      active: items.filter((i) => i.isActive).length,
      inactive: items.filter((i) => !i.isActive).length,
      pendingPasswordChange: items.filter((i) => i.forcePasswordChange).length,
    },
  });
});

// @desc    Deactivate or reactivate an employee account
// @route   PATCH /api/accounts/:userId/status
// @access  Private/Admin
const toggleAccountStatus = asyncHandler(async (req, res) => {
  const { isActive } = req.body;
  if (typeof isActive !== 'boolean') {
    throw new ApiError(400, 'isActive boolean value is required.');
  }

  const user = await User.findById(req.params.userId);
  if (!user) {
    throw new ApiError(404, 'Account not found.');
  }

  if (user._id.toString() === req.user._id.toString()) {
    throw new ApiError(400, 'You cannot deactivate your own administrator account.');
  }

  user.isActive = isActive;
  if (!isActive) {
    user.tokenVersion = (user.tokenVersion || 0) + 1;
  }
  await user.save({ validateBeforeSave: false });

  await Employee.findOneAndUpdate(
    { user: user._id },
    { $set: { employmentStatus: isActive ? 'Active' : 'Inactive' } }
  );

  return sendSuccess(
    res,
    200,
    isActive ? 'Employee account reactivated.' : 'Employee account deactivated and sessions revoked.',
    { userId: user._id, isActive: user.isActive }
  );
});

// @desc    Generate a new temporary password for an employee account (one-time return only; never stored in plaintext)
// @route   POST /api/accounts/:userId/reset-password
// @access  Private/Admin
const adminResetEmployeePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.userId);
  if (!user) {
    throw new ApiError(404, 'Account not found.');
  }

  if (user.role === 'admin' && user._id.toString() !== req.user._id.toString()) {
    throw new ApiError(403, 'Cannot reset another administrator password from this panel.');
  }

  const temporaryPassword = generateStrongTempPassword();
  user.password = temporaryPassword;
  user.forcePasswordChange = true;
  user.passwordChangedAt = new Date();
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  // Verify the stored password in MongoDB is a valid bcrypt hash matching the generated temp password
  const verifiedUser = await User.findById(user._id).select('+password');
  if (
    !verifiedUser ||
    !verifiedUser.password ||
    !verifiedUser.password.startsWith('$2') ||
    !(await verifiedUser.comparePassword(temporaryPassword))
  ) {
    throw new ApiError(500, 'Failed to securely save the new password. Please try again.');
  }

  // Clear any active failed-attempt counters / temporary lockouts so the employee can log in immediately
  await resetFailedAttempts({ identifierKey: user.email, user });

  return sendSuccess(
    res,
    200,
    'Temporary password generated and any active login lockout cleared. Share it securely — it will not be shown again.',
    {
      userId: user._id,
      loginEmail: user.email,
      temporaryPassword,
      forcePasswordChange: true,
      lockoutCleared: true,
    }
  );
});

const DEMO_ADMIN_FILTER = {
  role: 'admin',
  $or: [{ isDemoAdmin: true }, { email: 'demo.admin@worksphere.com' }],
};

const assertMainAdmin = (req) => {
  if (
    !req.user ||
    req.user.role !== 'admin' ||
    req.user.isDemoAdmin === true ||
    req.user.email === 'demo.admin@worksphere.com'
  ) {
    throw new ApiError(403, 'Only the primary Admin can manage Demo Admin accounts.');
  }
};

// @desc    Get Demo Admin account status (Primary Admin only)
// @route   GET /api/accounts/demo-admin
// @access  Private/MainAdmin
const getDemoAdminStatus = asyncHandler(async (req, res) => {
  assertMainAdmin(req);

  const demo = await User.findOne(DEMO_ADMIN_FILTER)
    .select('name email role isActive isDemoAdmin createdAt lastLoginAt')
    .lean();

  return sendSuccess(res, 200, 'Demo Admin status retrieved.', {
    exists: Boolean(demo),
    demoAdmin: demo
      ? {
          _id: demo._id,
          name: demo.name,
          email: demo.email,
          role: demo.role,
          isActive: Boolean(demo.isActive),
          isDemoAdmin: true,
          createdAt: demo.createdAt,
          lastLoginAt: demo.lastLoginAt || null,
        }
      : null,
  });
});

// @desc    Create a separate Demo Admin account (Primary Admin only)
// @route   POST /api/accounts/demo-admin
// @access  Private/MainAdmin
const createDemoAdmin = asyncHandler(async (req, res) => {
  assertMainAdmin(req);

  const { name, email, password } = req.body;
  const normalizedEmail = String(email || '').trim().toLowerCase();

  const existingDemo = await User.findOne(DEMO_ADMIN_FILTER).lean();
  if (existingDemo) {
    throw new ApiError(
      409,
      'A Demo Admin account already exists. Delete it before creating a new one.'
    );
  }

  const duplicateEmail = await User.findOne({ email: normalizedEmail }).lean();
  if (duplicateEmail) {
    throw new ApiError(409, 'An account with this email address already exists.');
  }

  const created = await User.create({
    name: String(name || '').trim(),
    email: normalizedEmail,
    verifiedEmail: normalizedEmail,
    emailVerified: true,
    password,
    role: 'admin',
    isActive: true,
    forcePasswordChange: false,
    isDemoAdmin: true,
  });

  return sendSuccess(res, 201, 'Demo Admin account created successfully.', {
    exists: true,
    demoAdmin: {
      _id: created._id,
      name: created.name,
      email: created.email,
      role: created.role,
      isActive: Boolean(created.isActive),
      isDemoAdmin: true,
      createdAt: created.createdAt,
      lastLoginAt: null,
    },
  });
});

// @desc    Delete the Demo Admin account (Primary Admin only; never deletes primary Admin or HR data)
// @route   DELETE /api/accounts/demo-admin
// @access  Private/MainAdmin
const deleteDemoAdmin = asyncHandler(async (req, res) => {
  assertMainAdmin(req);

  const demo = await User.findOne(DEMO_ADMIN_FILTER);
  if (!demo) {
    throw new ApiError(404, 'No Demo Admin account exists.');
  }

  if (
    demo._id.toString() === req.user._id.toString() ||
    (!demo.isDemoAdmin && demo.email !== 'demo.admin@worksphere.com')
  ) {
    throw new ApiError(403, 'The primary Admin account cannot be deleted.');
  }

  await Promise.all([
    User.deleteOne({ _id: demo._id }),
    RevokedToken.deleteMany({ user: demo._id }),
    PasswordResetOtp.deleteMany({ user: demo._id }),
  ]);

  return sendSuccess(res, 200, 'Demo Admin account deleted successfully.', {
    exists: false,
    demoAdmin: null,
  });
});

module.exports = {
  generateStrongTempPassword,
  listEmployeeAccounts,
  toggleAccountStatus,
  adminResetEmployeePassword,
  getDemoAdminStatus,
  createDemoAdmin,
  deleteDemoAdmin,
};
