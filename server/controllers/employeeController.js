const Employee = require('../models/Employee');
const User = require('../models/User');
const Department = require('../models/Department');
const Attendance = require('../models/Attendance');
const LeaveRequest = require('../models/LeaveRequest');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { escapeRegex, normalizeToUTCDate } = require('../utils/dateUtils');
const { normalizeIndianMobile } = require('../utils/phoneUtils');
const { saveAvatarFile, deleteAvatarFile } = require('../utils/avatarUpload');

const ALLOWED_SORT_FIELDS = {
  fullName: 'fullName',
  employeeId: 'employeeId',
  joiningDate: 'joiningDate',
  employmentStatus: 'employmentStatus',
  createdAt: 'createdAt',
  designation: 'designation',
};

// @desc    List employees with search, filter, sort, and pagination
// @route   GET /api/employees
// @access  Private/Admin
const getEmployees = asyncHandler(async (req, res) => {
  const {
    search = '',
    department = '',
    status = '',
    sortBy = 'createdAt',
    order = 'desc',
    page = 1,
    limit = 10,
  } = req.query;

  const query = {};

  if (search && search.trim()) {
    const safeRegex = new RegExp(escapeRegex(search.trim()), 'i');
    query.$or = [
      { fullName: safeRegex },
      { email: safeRegex },
      { employeeId: safeRegex },
      { designation: safeRegex },
      { phone: safeRegex },
    ];
  }

  if (department && department.trim()) {
    if (!/^[a-fA-F0-9]{24}$/.test(department.trim())) {
      throw new ApiError(400, 'Invalid department filter ID.');
    }
    query.department = department.trim();
  }

  if (status && ['Active', 'Inactive', 'On Leave'].includes(status.trim())) {
    query.employmentStatus = status.trim();
  }

  const sortField = ALLOWED_SORT_FIELDS[sortBy] || 'createdAt';
  const sortOrder = order === 'asc' ? 1 : -1;

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
  const skip = (pageNum - 1) * limitNum;

  const [employees, total] = await Promise.all([
    Employee.find(query)
      .populate('department', 'name code')
      .populate('user', 'role isActive lastLoginAt')
      .sort({ [sortField]: sortOrder })
      .skip(skip)
      .limit(limitNum),
    Employee.countDocuments(query),
  ]);

  return sendSuccess(res, 200, 'Employees retrieved successfully.', employees, {
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(total / limitNum) || 1,
  });
});

// @desc    Get single employee by ID
// @route   GET /api/employees/:id
// @access  Private (Admin or owning Employee)
const getEmployeeById = asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.params.id)
    .populate('department', 'name code description')
    .populate('user', 'role isActive lastLoginAt');

  if (!employee) {
    throw new ApiError(404, 'Employee not found.');
  }

  // Enforce ownership for non-admin users
  if (req.user.role !== 'admin' && employee.user._id.toString() !== req.user._id.toString()) {
    throw new ApiError(403, 'You do not have permission to view this employee record.');
  }

  return sendSuccess(res, 200, 'Employee retrieved successfully.', employee);
});

// @desc    Create a new employee and linked login account
// @route   POST /api/employees
// @access  Private/Admin
const createEmployee = asyncHandler(async (req, res) => {
  const {
    employeeId,
    fullName,
    email,
    password,
    phone,
    department,
    designation,
    joiningDate,
    employmentStatus,
    address,
    dateOfBirth,
    emergencyContact,
    bio,
  } = req.body;

  const normalizedEmail = email.toLowerCase().trim();
  const normalizedEmpId = employeeId.toUpperCase().trim();

  const existingDept = await Department.findById(department);
  if (!existingDept) {
    throw new ApiError(404, 'Selected department does not exist.');
  }

  const [existingEmpId, existingEmail, existingUser] = await Promise.all([
    Employee.findOne({ employeeId: normalizedEmpId }),
    Employee.findOne({ email: normalizedEmail }),
    User.findOne({ email: normalizedEmail }),
  ]);

  if (existingEmpId) {
    throw new ApiError(409, `Employee ID "${normalizedEmpId}" is already in use.`);
  }
  if (existingEmail || existingUser) {
    throw new ApiError(409, `Email "${normalizedEmail}" is already registered.`);
  }

  let normalizedMobile;
  if (phone && phone.trim()) {
    const parsedMobile = normalizeIndianMobile(phone);
    if (parsedMobile) {
      const mobileConflict = await User.findOne({ mobile: parsedMobile });
      if (mobileConflict) {
        throw new ApiError(409, 'An account with this mobile number already exists.');
      }
      normalizedMobile = parsedMobile;
    }
  }

  const normalizedJoiningDate = normalizeToUTCDate(joiningDate);
  if (!normalizedJoiningDate) {
    throw new ApiError(400, 'Joining date is invalid.');
  }

  const normalizedDob = dateOfBirth ? normalizeToUTCDate(dateOfBirth) : null;
  if (dateOfBirth && !normalizedDob) {
    throw new ApiError(400, 'Date of birth is invalid.');
  }

  // Create login account with least-privilege employee role
  const createdUser = await User.create({
    name: fullName.trim(),
    email: normalizedEmail,
    ...(normalizedMobile ? { mobile: normalizedMobile } : {}),
    password,
    role: 'employee',
    isActive: (employmentStatus || 'Active') !== 'Inactive',
  });

  let createdEmployee;
  try {
    createdEmployee = await Employee.create({
      employeeId: normalizedEmpId,
      user: createdUser._id,
      fullName: fullName.trim(),
      email: normalizedEmail,
      phone: phone ? phone.trim() : '',
      department,
      designation: designation.trim(),
      joiningDate: normalizedJoiningDate,
      employmentStatus: employmentStatus || 'Active',
      address: address ? address.trim() : '',
      dateOfBirth: normalizedDob,
      emergencyContact: emergencyContact ? emergencyContact.trim() : '',
      bio: bio ? bio.trim() : '',
    });
  } catch (err) {
    // Roll back orphan user if employee insert fails
    await User.findByIdAndDelete(createdUser._id);
    throw err;
  }

  const populated = await Employee.findById(createdEmployee._id)
    .populate('department', 'name code')
    .populate('user', 'role isActive');

  return sendSuccess(res, 201, 'Employee created successfully.', populated);
});

// @desc    Update employee record
// @route   PUT /api/employees/:id
// @access  Private/Admin
const updateEmployee = asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.params.id);
  if (!employee) {
    throw new ApiError(404, 'Employee not found.');
  }

  const {
    employeeId,
    fullName,
    email,
    phone,
    department,
    designation,
    joiningDate,
    employmentStatus,
    address,
    dateOfBirth,
    emergencyContact,
    bio,
  } = req.body;

  if (department) {
    const deptExists = await Department.findById(department);
    if (!deptExists) {
      throw new ApiError(404, 'Selected department does not exist.');
    }
    employee.department = department;
  }

  if (employeeId !== undefined) {
    const normalizedEmpId = employeeId.toUpperCase().trim();
    const conflict = await Employee.findOne({ employeeId: normalizedEmpId, _id: { $ne: employee._id } });
    if (conflict) {
      throw new ApiError(409, `Employee ID "${normalizedEmpId}" is already in use.`);
    }
    employee.employeeId = normalizedEmpId;
  }

  let emailChanged = false;
  if (email !== undefined) {
    const normalizedEmail = email.toLowerCase().trim();
    if (normalizedEmail !== employee.email) {
      const [empConflict, userConflict] = await Promise.all([
        Employee.findOne({ email: normalizedEmail, _id: { $ne: employee._id } }),
        User.findOne({ email: normalizedEmail, _id: { $ne: employee.user } }),
      ]);
      if (empConflict || userConflict) {
        throw new ApiError(409, `Email "${normalizedEmail}" is already registered.`);
      }
      employee.email = normalizedEmail;
      emailChanged = true;
    }
  }

  if (fullName !== undefined) employee.fullName = (fullName ?? '').trim();
  if (phone !== undefined) employee.phone = (phone ?? '').trim();
  if (designation !== undefined) employee.designation = (designation ?? '').trim();
  if (joiningDate !== undefined) {
    const parsedJoining = normalizeToUTCDate(joiningDate);
    if (!parsedJoining) throw new ApiError(400, 'Joining date is invalid.');
    employee.joiningDate = parsedJoining;
  }
  if (employmentStatus !== undefined) employee.employmentStatus = employmentStatus;
  if (address !== undefined) employee.address = (address ?? '').trim();
  if (dateOfBirth !== undefined) {
    if (dateOfBirth === '' || dateOfBirth === null) {
      employee.dateOfBirth = null;
    } else {
      const parsedDob = normalizeToUTCDate(dateOfBirth);
      if (!parsedDob) throw new ApiError(400, 'Date of birth is invalid.');
      employee.dateOfBirth = parsedDob;
    }
  }
  if (emergencyContact !== undefined) employee.emergencyContact = (emergencyContact ?? '').trim();
  if (bio !== undefined) employee.bio = (bio ?? '').trim();

  await employee.save();

  // Keep linked User account synchronized
  const userUpdates = {};
  if (fullName !== undefined) userUpdates.name = employee.fullName;
  if (emailChanged) userUpdates.email = employee.email;
  if (phone !== undefined) {
    const parsedMobile = normalizeIndianMobile(employee.phone);
    if (parsedMobile) {
      const mobileConflict = await User.findOne({ mobile: parsedMobile, _id: { $ne: employee.user } });
      if (mobileConflict) {
        throw new ApiError(409, 'An account with this mobile number already exists.');
      }
      userUpdates.mobile = parsedMobile;
    }
  }
  if (employmentStatus !== undefined) {
    userUpdates.isActive = employmentStatus !== 'Inactive';
  }
  if (Object.keys(userUpdates).length > 0) {
    await User.findByIdAndUpdate(employee.user, userUpdates);
  }

  const updated = await Employee.findById(employee._id)
    .populate('department', 'name code')
    .populate('user', 'role isActive lastLoginAt');

  return sendSuccess(res, 200, 'Employee updated successfully.', updated);
});

// @desc    Delete employee and linked records
// @route   DELETE /api/employees/:id
// @access  Private/Admin
const deleteEmployee = asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.params.id);
  if (!employee) {
    throw new ApiError(404, 'Employee not found.');
  }

  if (employee.user.toString() === req.user._id.toString()) {
    throw new ApiError(400, 'You cannot delete your own administrator account.');
  }

  if (employee.avatarUrl) {
    deleteAvatarFile(employee.avatarUrl);
  }

  await Promise.all([
    Attendance.deleteMany({ employee: employee._id }),
    LeaveRequest.deleteMany({ employee: employee._id }),
    Employee.findByIdAndDelete(employee._id),
    User.findByIdAndDelete(employee.user),
  ]);

  return sendSuccess(res, 200, 'Employee and associated records deleted successfully.', {
    id: employee._id,
  });
});

// @desc    Admin upload/change an employee's profile picture
// @route   POST /api/employees/:id/avatar
// @access  Private/Admin
const uploadEmployeeAvatar = asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.params.id);
  if (!employee) {
    throw new ApiError(404, 'Employee not found.');
  }

  const avatarUrl = saveAvatarFile(req.file);
  const oldUrl = employee.avatarUrl || '';

  employee.avatarUrl = avatarUrl;
  await employee.save();
  await User.findByIdAndUpdate(employee.user, { avatarUrl });

  if (oldUrl && oldUrl !== avatarUrl) {
    deleteAvatarFile(oldUrl);
  }

  const updated = await Employee.findById(employee._id)
    .populate('department', 'name code')
    .populate('user', 'role isActive lastLoginAt');

  return sendSuccess(res, 200, 'Employee profile picture updated.', updated);
});

// @desc    Admin remove an employee's profile picture
// @route   DELETE /api/employees/:id/avatar
// @access  Private/Admin
const removeEmployeeAvatar = asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.params.id);
  if (!employee) {
    throw new ApiError(404, 'Employee not found.');
  }

  const oldUrl = employee.avatarUrl || '';
  employee.avatarUrl = '';
  await employee.save();
  await User.findByIdAndUpdate(employee.user, { avatarUrl: '' });

  if (oldUrl) {
    deleteAvatarFile(oldUrl);
  }

  const updated = await Employee.findById(employee._id)
    .populate('department', 'name code')
    .populate('user', 'role isActive lastLoginAt');

  return sendSuccess(res, 200, 'Employee profile picture removed.', updated);
});

module.exports = {
  getEmployees,
  getEmployeeById,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  uploadEmployeeAvatar,
  removeEmployeeAvatar,
};
