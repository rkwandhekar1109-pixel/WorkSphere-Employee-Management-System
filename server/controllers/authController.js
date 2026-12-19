const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Employee = require('../models/Employee');
const Department = require('../models/Department');
const EmployeeInvite = require('../models/EmployeeInvite');
const PasswordResetOtp = require('../models/PasswordResetOtp');
const RevokedToken = require('../models/RevokedToken');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { generateToken } = require('../utils/token');
const { normalizeToUTCDate } = require('../utils/dateUtils');
const { sendPasswordResetOtpEmail } = require('../utils/mailer');
const {
  assertNotLocked,
  recordFailedAttempt,
  resetFailedAttempts,
} = require('../utils/loginRateLimit');
const {
  normalizeIndianMobile,
  formatIndianMobile,
  isEmailIdentifier,
} = require('../utils/phoneUtils');

/**
 * Shared credential authentication helper.
 * Supports login by registered email OR normalized 10-digit Indian mobile number.
 * Optionally enforces a portal role ('admin' for HR Portal, 'employee' for Employee Portal).
 */
const authenticateUser = async (req, res, expectedRole = null) => {
  const rawIdentifier = String(
    req.body.identifier !== undefined && req.body.identifier !== ''
      ? req.body.identifier
      : req.body.email || ''
  ).trim();
  const { password } = req.body;

  let lookupQuery;
  let identifierKey;
  if (isEmailIdentifier(rawIdentifier)) {
    identifierKey = rawIdentifier.toLowerCase();
    lookupQuery = { email: identifierKey };
  } else {
    const normalizedMobile = normalizeIndianMobile(rawIdentifier);
    if (!normalizedMobile) {
      throw new ApiError(400, 'Please enter a valid email address or Indian mobile number.');
    }
    identifierKey = normalizedMobile;
    lookupQuery = { mobile: normalizedMobile };
  }

  const clientIp = req.ip || req.socket?.remoteAddress || '';
  const user = await User.findOne(lookupQuery).select('+password');

  // Enforce progressive server-side lockout BEFORE comparing passwords (cannot bypass via email/mobile switch or repeated requests)
  await assertNotLocked({ identifierKey, user, ip: clientIp });

  if (!user) {
    const failState = await recordFailedAttempt({ identifierKey, user: null, ip: clientIp });
    if (failState.isLocked) {
      throw failState.lockoutError;
    }
    throw new ApiError(
      401,
      'Invalid credentials. Please check your details and try again.',
      null,
      { attemptsRemaining: failState.attemptsRemaining }
    );
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    const failState = await recordFailedAttempt({ identifierKey, user, ip: clientIp });
    if (failState.isLocked) {
      throw failState.lockoutError;
    }
    throw new ApiError(
      401,
      'Invalid credentials. Please check your details and try again.',
      null,
      { attemptsRemaining: failState.attemptsRemaining }
    );
  }

  if (!user.isActive) {
    throw new ApiError(403, 'Your account has been deactivated. Contact HR for assistance.');
  }

  if (expectedRole && user.role !== expectedRole) {
    throw new ApiError(
      403,
      expectedRole === 'admin'
        ? 'This account is not authorized to access the HR Portal.'
        : 'Please use the HR Portal to sign in with an HR account.'
    );
  }

  // Successful authentication: reset consecutive failed attempts & escalation level
  await resetFailedAttempts({ identifierKey, user });

  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });

  const employee = await Employee.findOne({ user: user._id })
    .populate('department', 'name code')
    .select('employeeId fullName designation department employmentStatus phone avatarUrl');

  const token = generateToken(user);

  return sendSuccess(res, 200, 'Login successful.', {
    token,
    user: {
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
      isDemoAdmin: Boolean(user.isDemoAdmin || user.email === 'demo.admin@worksphere.com'),
      lastLoginAt: user.lastLoginAt,
      employee: employee || null,
    },
  });
};

// @desc    Backward-compatible login (supports email or mobile)
// @route   POST /api/auth/login
// @access  Public
const login = asyncHandler(async (req, res) => authenticateUser(req, res, null));

// @desc    HR / Admin Portal login (email or mobile, admin role only)
// @route   POST /api/auth/hr/login
// @access  Public
const hrLogin = asyncHandler(async (req, res) => authenticateUser(req, res, 'admin'));

// @desc    Employee Portal login (email or mobile, employee role only)
// @route   POST /api/auth/employee/login
// @access  Public
const employeeLogin = asyncHandler(async (req, res) => authenticateUser(req, res, 'employee'));

/**
 * Generates a unique employee ID for self-registered employees.
 */
const generateEmployeeId = async () => {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const suffix = crypto.randomInt(2000, 99999);
    const candidate = `WS-${suffix}`;
    const exists = await Employee.exists({ employeeId: candidate });
    if (!exists) return candidate;
  }
  return `WS-${Date.now().toString().slice(-6)}`;
};

// @desc    Register a new employee using an HR-whitelisted email (atomic invite claim)
// @route   POST /api/auth/employee/register
// @access  Public (strictly requires approved HR whitelist invitation)
const registerEmployee = asyncHandler(async (req, res) => {
  const { fullName, mobile, email, password } = req.body;
  const normalizedEmail = String(email).trim().toLowerCase();
  const normalizedMobile = normalizeIndianMobile(mobile);

  if (!normalizedMobile) {
    throw new ApiError(400, 'Please enter a valid 10-digit Indian mobile number.');
  }

  // Pre-check duplicate account before claiming the invitation
  const [existingUserByEmail, existingEmployeeByEmail, existingUserByMobile] = await Promise.all([
    User.findOne({ email: normalizedEmail }),
    Employee.findOne({ email: normalizedEmail }),
    User.findOne({ mobile: normalizedMobile }),
  ]);

  if (existingUserByEmail || existingEmployeeByEmail) {
    throw new ApiError(409, 'An account with this work email is already registered.');
  }

  if (existingUserByMobile) {
    throw new ApiError(409, 'An account with this mobile number is already registered.');
  }

  // Check whitelist status to return clear, accurate error messages
  const inviteCheck = await EmployeeInvite.findOne({ email: normalizedEmail });
  if (!inviteCheck) {
    throw new ApiError(
      403,
      'This email address is not approved for employee registration. Please contact HR to request access.'
    );
  }
  if (inviteCheck.status === 'Revoked') {
    throw new ApiError(
      403,
      'The registration invitation for this email has been revoked. Please contact HR.'
    );
  }
  if (inviteCheck.status === 'Used') {
    throw new ApiError(
      409,
      'This registration invitation has already been used. Please sign in instead.'
    );
  }

  // Atomically claim the approved invitation to prevent concurrent double-registration race conditions
  const claimedInvite = await EmployeeInvite.findOneAndUpdate(
    { _id: inviteCheck._id, email: normalizedEmail, status: 'Approved' },
    { $set: { status: 'Used', usedAt: new Date() } },
    { new: true }
  );

  if (!claimedInvite) {
    throw new ApiError(
      409,
      'This registration invitation is no longer available. Please sign in or contact HR.'
    );
  }

  const releaseInvite = async () => {
    await EmployeeInvite.findByIdAndUpdate(claimedInvite._id, {
      $set: { status: 'Approved', usedAt: null, usedBy: null },
    });
  };

  let createdUser = null;
  let createdEmployee = null;

  try {
    // SECURITY: Always hardcode role to 'employee', ignoring any role submitted in request body
    createdUser = await User.create({
      name: fullName.trim(),
      email: normalizedEmail,
      mobile: normalizedMobile,
      password,
      role: 'employee',
      isActive: true,
    });

    // Resolve department for linked Employee profile (use invite's department or first available)
    let targetDeptId = claimedInvite.department || null;
    if (targetDeptId) {
      const deptExists = await Department.exists({ _id: targetDeptId });
      if (!deptExists) targetDeptId = null;
    }
    if (!targetDeptId) {
      const defaultDept = await Department.findOne().sort({ createdAt: 1 }).select('_id');
      targetDeptId = defaultDept ? defaultDept._id : null;
    }

    if (targetDeptId) {
      const employeeId = await generateEmployeeId();
      createdEmployee = await Employee.create({
        employeeId,
        user: createdUser._id,
        fullName: fullName.trim(),
        email: normalizedEmail,
        phone: formatIndianMobile(normalizedMobile),
        department: targetDeptId,
        designation: claimedInvite.designation || 'Team Member',
        joiningDate: normalizeToUTCDate(new Date()),
        employmentStatus: 'Active',
      });
    }

    await EmployeeInvite.findByIdAndUpdate(claimedInvite._id, {
      $set: { usedBy: createdUser._id },
    });
  } catch (err) {
    if (createdEmployee) {
      await Employee.findByIdAndDelete(createdEmployee._id);
    }
    if (createdUser) {
      await User.findByIdAndDelete(createdUser._id);
    }
    await releaseInvite();
    throw err;
  }

  return sendSuccess(res, 201, 'Registration successful! You can now sign in to the Employee Portal.', {
    user: {
      id: createdUser._id,
      name: createdUser.name,
      email: createdUser.email,
      mobile: createdUser.mobile,
      role: createdUser.role,
    },
    employeeId: createdEmployee ? createdEmployee.employeeId : null,
  });
});

// @desc    Get currently authenticated user
// @route   GET /api/auth/me
// @access  Private
const getMe = asyncHandler(async (req, res) => {
  const employee = await Employee.findOne({ user: req.user._id })
    .populate('department', 'name code')
    .select('-__v');

  return sendSuccess(res, 200, 'User profile retrieved.', {
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      username: req.user.username || '',
      verifiedEmail: req.user.verifiedEmail || '',
      emailVerified: Boolean(req.user.emailVerified),
      isGeneratedLogin: Boolean(req.user.isGeneratedLogin),
      mobile: req.user.mobile || '',
      avatarUrl: req.user.avatarUrl || employee?.avatarUrl || '',
      role: req.user.role,
      isActive: req.user.isActive,
      forcePasswordChange: Boolean(req.user.forcePasswordChange),
      isDemoAdmin: Boolean(req.user.isDemoAdmin || req.user.email === 'demo.admin@worksphere.com'),
      lastLoginAt: req.user.lastLoginAt,
      employee: employee || null,
    },
  });
});

// @desc    Logout user (stateless JWT acknowledgement)
// @route   POST /api/auth/logout
// @access  Private
const logout = asyncHandler(async (req, res) => {
  const token =
    req.authToken ||
    (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')
      ? req.headers.authorization.split(' ')[1]
      : null);

  if (token && req.user) {
    const tokenHash = RevokedToken.hashToken(token);
    const expMs = req.authTokenPayload?.exp
      ? req.authTokenPayload.exp * 1000
      : Date.now() + 7 * 24 * 60 * 60 * 1000;

    await RevokedToken.updateOne(
      { tokenHash },
      {
        $setOnInsert: {
          tokenHash,
          user: req.user._id,
          expiresAt: new Date(expMs),
        },
      },
      { upsert: true }
    );
  }

  return sendSuccess(res, 200, 'Logged out successfully.', null);
});

// @desc    Change own password
// @route   PUT /api/auth/change-password
// @access  Private
const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  if (currentPassword === newPassword) {
    throw new ApiError(400, 'New password must be different from your current password.');
  }

  const user = await User.findById(req.user._id).select('+password');
  if (!user) {
    throw new ApiError(404, 'User not found.');
  }

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    throw new ApiError(401, 'Current password is incorrect.');
  }

  user.password = newPassword;
  user.passwordChangedAt = new Date();
  user.forcePasswordChange = false;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  return sendSuccess(res, 200, 'Password updated successfully. Please log in again.', {
    requiresReLogin: true,
  });
});

const OTP_EXPIRY_MINUTES = 5;
const OTP_RESEND_COOLDOWN_SECONDS = 60;
const RESET_TOKEN_EXPIRY_MINUTES = 10;

const hashResetToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

// @desc    Request password reset OTP (5-min expiry, 60s cooldown, bcrypt-hashed OTP, anti-enumeration)
// @route   POST /api/auth/forgot-password
// @access  Public (rate limited)
const forgotPassword = asyncHandler(async (req, res) => {
  const email = String(req.body.email).trim().toLowerCase();
  const portal = req.body.portal || 'employee';
  const expectedRole = portal === 'hr' ? 'admin' : 'employee';

  const genericMessage =
    'If an active account exists for this email address, a 6-digit OTP has been sent.';

  // Match either login email OR stored verified contact email; never send OTP to unverified generated login placeholder
  const user = await User.findOne({
    role: expectedRole,
    isActive: true,
    $or: [{ verifiedEmail: email }, { email, isGeneratedLogin: { $ne: true } }],
  });
  if (!user) {
    // Always respond identically to avoid leaking account existence or role
    return sendSuccess(res, 200, genericMessage, {
      expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    });
  }

  const targetInbox = user.verifiedEmail || user.email;

  const now = new Date();
  const recent = await PasswordResetOtp.findOne({
    user: user._id,
    usedAt: null,
  }).sort({ createdAt: -1 });

  if (recent) {
    const elapsedSec = Math.floor((now.getTime() - new Date(recent.lastSentAt).getTime()) / 1000);
    if (elapsedSec < OTP_RESEND_COOLDOWN_SECONDS) {
      const waitSec = OTP_RESEND_COOLDOWN_SECONDS - elapsedSec;
      throw new ApiError(
        429,
        `Please wait ${waitSec} second(s) before requesting another OTP.`
      );
    }
  }

  // Generate cryptographically secure 6-digit OTP and store ONLY its bcrypt hash
  const otp = String(crypto.randomInt(100000, 1000000));
  const salt = await bcrypt.genSalt(10);
  const otpHash = await bcrypt.hash(otp, salt);

  // Invalidate any previous unused OTPs for this user
  await PasswordResetOtp.updateMany(
    { user: user._id, usedAt: null },
    { $set: { usedAt: now } }
  );

  await PasswordResetOtp.create({
    user: user._id,
    email: targetInbox,
    role: user.role,
    otpHash,
    expiresAt: new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000),
    attempts: 0,
    maxAttempts: 5,
    lastSentAt: now,
  });

  await sendPasswordResetOtpEmail({
    to: targetInbox,
    name: user.name,
    otp,
    expiresMinutes: OTP_EXPIRY_MINUTES,
    portalLabel: portal === 'hr' ? 'WorkSphere HR Portal' : 'WorkSphere Employee Portal',
  });

  return sendSuccess(res, 200, genericMessage, {
    expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
    cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
  });
});

// @desc    Verify 6-digit OTP and issue one-time resetToken
// @route   POST /api/auth/verify-reset-otp
// @access  Public (rate limited)
const verifyResetOtp = asyncHandler(async (req, res) => {
  const email = String(req.body.email).trim().toLowerCase();
  const otp = String(req.body.otp).trim();
  const portal = req.body.portal || 'employee';
  const expectedRole = portal === 'hr' ? 'admin' : 'employee';

  const record = await PasswordResetOtp.findOne({
    email,
    role: expectedRole,
    usedAt: null,
  }).sort({ createdAt: -1 });

  if (!record) {
    throw new ApiError(400, 'Invalid or expired OTP. Please request a new one.');
  }

  const now = new Date();
  if (now > new Date(record.expiresAt)) {
    throw new ApiError(400, 'This OTP has expired. Please request a new OTP.');
  }

  if (record.attempts >= record.maxAttempts) {
    throw new ApiError(
      429,
      'Too many incorrect OTP attempts. Please request a new OTP.'
    );
  }

  const isMatch = await bcrypt.compare(otp, record.otpHash);
  if (!isMatch) {
    record.attempts += 1;
    await record.save();
    const remaining = Math.max(0, record.maxAttempts - record.attempts);
    throw new ApiError(
      400,
      remaining > 0
        ? `Incorrect OTP. ${remaining} attempt(s) remaining.`
        : 'Too many incorrect OTP attempts. Please request a new OTP.'
    );
  }

  const resetToken = crypto.randomBytes(32).toString('hex');
  record.verifiedAt = now;
  record.resetTokenHash = hashResetToken(resetToken);
  record.resetTokenExpiresAt = new Date(now.getTime() + RESET_TOKEN_EXPIRY_MINUTES * 60 * 1000);
  await record.save();

  return sendSuccess(res, 200, 'OTP verified successfully. You may now set a new password.', {
    resetToken,
  });
});

// @desc    Reset password using verified one-time resetToken & invalidate existing sessions
// @route   POST /api/auth/reset-password
// @access  Public (rate limited)
const resetPassword = asyncHandler(async (req, res) => {
  const email = String(req.body.email).trim().toLowerCase();
  const resetToken = String(req.body.resetToken).trim();
  const { newPassword } = req.body;
  const portal = req.body.portal || 'employee';
  const expectedRole = portal === 'hr' ? 'admin' : 'employee';

  const tokenHash = hashResetToken(resetToken);
  const now = new Date();

  const record = await PasswordResetOtp.findOne({
    email,
    role: expectedRole,
    resetTokenHash: tokenHash,
    usedAt: null,
  });

  if (!record || !record.verifiedAt) {
    throw new ApiError(400, 'Invalid or already-used reset session. Please restart the flow.');
  }

  if (!record.resetTokenExpiresAt || now > new Date(record.resetTokenExpiresAt)) {
    throw new ApiError(400, 'Your password reset session has expired. Please request a new OTP.');
  }

  const user = await User.findById(record.user).select('+password');
  if (!user || !user.isActive) {
    throw new ApiError(404, 'Account not found or inactive.');
  }

  const isSameAsOld = await user.comparePassword(newPassword);
  if (isSameAsOld) {
    throw new ApiError(400, 'New password must be different from your previous password.');
  }

  user.password = newPassword;
  user.passwordChangedAt = now;
  user.forcePasswordChange = false;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  // Clear any active failed-attempt counters / temporary lockouts after successful OTP reset
  await resetFailedAttempts({ identifierKey: user.email, user });

  record.usedAt = now;
  record.resetTokenHash = null;
  await record.save();

  return sendSuccess(
    res,
    200,
    'Password reset successful! Please sign in with your new password.',
    null
  );
});

// @desc    Return default Admin demo credentials in LOCAL DEVELOPMENT ONLY (loopback only, never employees)
// @route   GET /api/auth/dev-admin-demo
// @access  Development + Loopback only
const getDevAdminDemoCredentials = asyncHandler(async (req, res) => {
  if (process.env.NODE_ENV !== 'development') {
    throw new ApiError(404, 'Not found.');
  }

  const remoteIp = req.ip || req.socket?.remoteAddress || '';
  const isLoopback = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remoteIp);
  if (!isLoopback) {
    throw new ApiError(403, 'Demo credentials are available only from localhost.');
  }

  const email = process.env.SEED_ADMIN_EMAIL || '';
  const password = process.env.SEED_ADMIN_PASSWORD || '';
  if (!email || !password) {
    return sendSuccess(res, 200, 'No default admin seed credentials configured.', null);
  }

  return sendSuccess(res, 200, 'Development admin demo credentials retrieved.', {
    email,
    password,
  });
});

module.exports = {
  login,
  hrLogin,
  employeeLogin,
  registerEmployee,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
  getMe,
  logout,
  changePassword,
  getDevAdminDemoCredentials,
};
