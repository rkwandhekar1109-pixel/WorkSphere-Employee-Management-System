const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Employee = require('../models/Employee');
const RevokedToken = require('../models/RevokedToken');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

/**
 * Verifies the Bearer JWT token and attaches the user (and linked employee, if any) to req.
 */
const protect = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new ApiError(401, 'Authentication required. Please log in.');
  }

  const token = authHeader.split(' ')[1];
  if (!token) {
    throw new ApiError(401, 'Authentication token is missing.');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new ApiError(401, 'Your session has expired. Please log in again.');
    }
    throw new ApiError(401, 'Invalid authentication token.');
  }

  const tokenHash = RevokedToken.hashToken(token);
  const isRevoked = await RevokedToken.exists({ tokenHash });
  if (isRevoked) {
    throw new ApiError(401, 'Your session has been logged out. Please log in again.');
  }

  const user = await User.findById(decoded.id).select('-password');
  if (!user) {
    throw new ApiError(401, 'The account associated with this token no longer exists.');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'Your account has been deactivated. Contact an administrator.');
  }

  // Invalidate previously issued JWTs after password change or password reset
  const tokenVersion = decoded.tv ?? 0;
  if (tokenVersion !== (user.tokenVersion || 0)) {
    throw new ApiError(401, 'Your session was invalidated after a password change. Please log in again.');
  }

  req.user = user;
  req.authToken = token;
  req.authTokenPayload = decoded;

  // Attach linked employee record for convenience in employee-scoped routes
  const employee = await Employee.findOne({ user: user._id }).select('_id employeeId fullName department employmentStatus');
  req.employee = employee || null;

  next();
});

/**
 * Restricts route access to specified user roles.
 */
const authorize = (...roles) => (req, _res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return next(new ApiError(403, 'You do not have permission to perform this action.'));
  }
  return next();
};

module.exports = { protect, authorize };
