const EmployeeInvite = require('../models/EmployeeInvite');
const User = require('../models/User');
const Department = require('../models/Department');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { escapeRegex } = require('../utils/dateUtils');

// @desc    List employee registration whitelist invitations with search, filter, pagination
// @route   GET /api/invitations
// @access  Private/Admin
const getInvitations = asyncHandler(async (req, res) => {
  const { search = '', status = '', page = 1, limit = 15 } = req.query;

  const query = {};

  if (search && search.trim()) {
    const safeRegex = new RegExp(escapeRegex(search.trim()), 'i');
    query.$or = [
      { email: safeRegex },
      { invitedName: safeRegex },
      { designation: safeRegex },
      { notes: safeRegex },
    ];
  }

  if (status && ['Approved', 'Used', 'Revoked'].includes(status.trim())) {
    query.status = status.trim();
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
  const skip = (pageNum - 1) * limitNum;

  const [invitations, total, summaryAgg] = await Promise.all([
    EmployeeInvite.find(query)
      .populate('department', 'name code')
      .populate('invitedBy', 'name email')
      .populate('usedBy', 'name email mobile')
      .populate('revokedBy', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum),
    EmployeeInvite.countDocuments(query),
    EmployeeInvite.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  const summary = { total: 0, approved: 0, used: 0, revoked: 0 };
  for (const row of summaryAgg) {
    if (row._id === 'Approved') summary.approved = row.count;
    if (row._id === 'Used') summary.used = row.count;
    if (row._id === 'Revoked') summary.revoked = row.count;
    summary.total += row.count;
  }

  return sendSuccess(
    res,
    200,
    'Invitations retrieved successfully.',
    { items: invitations, summary },
    {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    }
  );
});

// @desc    Add an approved employee email to the registration whitelist
// @route   POST /api/invitations
// @access  Private/Admin
const createInvitation = asyncHandler(async (req, res) => {
  const { email, invitedName = '', department = null, designation = '', notes = '' } = req.body;
  const normalizedEmail = email.trim().toLowerCase();

  // Check if a user account already exists for this email
  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    throw new ApiError(409, `An account with email "${normalizedEmail}" is already registered.`);
  }

  if (department) {
    const deptExists = await Department.findById(department);
    if (!deptExists) {
      throw new ApiError(404, 'Selected department does not exist.');
    }
  }

  const existingInvite = await EmployeeInvite.findOne({ email: normalizedEmail });
  if (existingInvite) {
    if (existingInvite.status === 'Approved') {
      throw new ApiError(409, `"${normalizedEmail}" is already on the approved whitelist.`);
    }
    if (existingInvite.status === 'Used') {
      throw new ApiError(409, `The invitation for "${normalizedEmail}" has already been used.`);
    }

    // Re-approve a previously revoked invitation cleanly
    existingInvite.status = 'Approved';
    existingInvite.invitedName = invitedName.trim();
    existingInvite.department = department || null;
    existingInvite.designation = designation.trim();
    existingInvite.notes = notes.trim();
    existingInvite.invitedBy = req.user._id;
    existingInvite.revokedBy = null;
    existingInvite.revokedAt = null;
    await existingInvite.save();

    const populatedReapproved = await EmployeeInvite.findById(existingInvite._id)
      .populate('department', 'name code')
      .populate('invitedBy', 'name email');

    return sendSuccess(
      res,
      200,
      'Previously revoked invitation has been re-approved.',
      populatedReapproved
    );
  }

  const invite = await EmployeeInvite.create({
    email: normalizedEmail,
    invitedName: invitedName.trim(),
    department: department || null,
    designation: designation.trim(),
    notes: notes.trim(),
    status: 'Approved',
    invitedBy: req.user._id,
  });

  const populated = await EmployeeInvite.findById(invite._id)
    .populate('department', 'name code')
    .populate('invitedBy', 'name email');

  return sendSuccess(res, 201, 'Employee email added to registration whitelist.', populated);
});

// @desc    Revoke an unused approved invitation
// @route   PATCH /api/invitations/:id/revoke
// @access  Private/Admin
const revokeInvitation = asyncHandler(async (req, res) => {
  const invite = await EmployeeInvite.findById(req.params.id);
  if (!invite) {
    throw new ApiError(404, 'Invitation not found.');
  }

  if (invite.status === 'Used') {
    throw new ApiError(400, 'Cannot revoke an invitation that has already been used.');
  }

  if (invite.status === 'Revoked') {
    throw new ApiError(400, 'This invitation has already been revoked.');
  }

  invite.status = 'Revoked';
  invite.revokedBy = req.user._id;
  invite.revokedAt = new Date();
  await invite.save();

  const populated = await EmployeeInvite.findById(invite._id)
    .populate('department', 'name code')
    .populate('invitedBy', 'name email')
    .populate('revokedBy', 'name email');

  return sendSuccess(res, 200, 'Invitation revoked successfully.', populated);
});

// @desc    Remove an unused or revoked invitation
// @route   DELETE /api/invitations/:id
// @access  Private/Admin
const deleteInvitation = asyncHandler(async (req, res) => {
  const invite = await EmployeeInvite.findById(req.params.id);
  if (!invite) {
    throw new ApiError(404, 'Invitation not found.');
  }

  if (invite.status === 'Used') {
    throw new ApiError(
      400,
      'Used invitations cannot be deleted because they serve as a registration audit trail.'
    );
  }

  await EmployeeInvite.findByIdAndDelete(invite._id);

  return sendSuccess(res, 200, 'Invitation removed successfully.', { id: invite._id });
});

module.exports = {
  getInvitations,
  createInvitation,
  revokeInvitation,
  deleteInvitation,
};
