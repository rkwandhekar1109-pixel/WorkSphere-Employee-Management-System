const LeaveRequest = require('../models/LeaveRequest');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { normalizeToUTCDate, countInclusiveDays } = require('../utils/dateUtils');

// @desc    List leave requests (admin: all with filters, employee: own only)
// @route   GET /api/leaves
// @access  Private
const getLeaveRequests = asyncHandler(async (req, res) => {
  const { status = '', leaveType = '', employee = '', page = 1, limit = 15 } = req.query;

  const query = {};

  if (req.user.role !== 'admin') {
    if (!req.employee) {
      return sendSuccess(res, 200, 'No employee profile linked to this account.', [], {
        total: 0,
        page: 1,
        limit: 15,
        totalPages: 1,
      });
    }
    query.employee = req.employee._id;
  } else if (employee && employee.trim()) {
    if (!/^[a-fA-F0-9]{24}$/.test(employee.trim())) {
      throw new ApiError(400, 'Invalid employee filter ID.');
    }
    query.employee = employee.trim();
  }

  if (status && ['Pending', 'Approved', 'Rejected'].includes(status.trim())) {
    query.status = status.trim();
  }

  if (leaveType && ['Sick', 'Casual', 'Annual', 'Emergency', 'Unpaid'].includes(leaveType.trim())) {
    query.leaveType = leaveType.trim();
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
  const skip = (pageNum - 1) * limitNum;

  const [requests, total] = await Promise.all([
    LeaveRequest.find(query)
      .populate({
        path: 'employee',
        select: 'employeeId fullName email designation department',
        populate: { path: 'department', select: 'name code' },
      })
      .populate('reviewedBy', 'name email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum),
    LeaveRequest.countDocuments(query),
  ]);

  return sendSuccess(res, 200, 'Leave requests retrieved successfully.', requests, {
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(total / limitNum) || 1,
  });
});

// @desc    Get single leave request
// @route   GET /api/leaves/:id
// @access  Private (Admin or owning Employee)
const getLeaveById = asyncHandler(async (req, res) => {
  const leave = await LeaveRequest.findById(req.params.id)
    .populate({
      path: 'employee',
      select: 'employeeId fullName email designation department user',
      populate: { path: 'department', select: 'name code' },
    })
    .populate('reviewedBy', 'name email role');

  if (!leave) {
    throw new ApiError(404, 'Leave request not found.');
  }

  if (req.user.role !== 'admin' && leave.employee.user.toString() !== req.user._id.toString()) {
    throw new ApiError(403, 'You do not have permission to view this leave request.');
  }

  return sendSuccess(res, 200, 'Leave request retrieved successfully.', leave);
});

// @desc    Submit a leave request (Employee)
// @route   POST /api/leaves
// @access  Private
const createLeaveRequest = asyncHandler(async (req, res) => {
  if (!req.employee) {
    throw new ApiError(
      400,
      'Your account is not linked to an employee profile and cannot submit leave requests.'
    );
  }

  const { leaveType, startDate, endDate, reason } = req.body;

  const start = normalizeToUTCDate(startDate);
  const end = normalizeToUTCDate(endDate);

  if (!start || !end) {
    throw new ApiError(400, 'Start date and end date must be valid dates.');
  }

  if (end < start) {
    throw new ApiError(400, 'End date cannot be earlier than start date.');
  }

  const totalDays = countInclusiveDays(start, end);
  if (totalDays > 90) {
    throw new ApiError(400, 'A single leave request cannot exceed 90 days.');
  }

  // Prevent overlapping pending/approved leave requests for the same employee
  const overlapping = await LeaveRequest.findOne({
    employee: req.employee._id,
    status: { $in: ['Pending', 'Approved'] },
    startDate: { $lte: end },
    endDate: { $gte: start },
  });

  if (overlapping) {
    throw new ApiError(
      409,
      'You already have a pending or approved leave request overlapping these dates.'
    );
  }

  const leave = await LeaveRequest.create({
    employee: req.employee._id,
    leaveType,
    startDate: start,
    endDate: end,
    totalDays,
    reason: reason.trim(),
    status: 'Pending',
  });

  const populated = await LeaveRequest.findById(leave._id).populate({
    path: 'employee',
    select: 'employeeId fullName designation department',
    populate: { path: 'department', select: 'name code' },
  });

  return sendSuccess(res, 201, 'Leave request submitted successfully.', populated);
});

// @desc    Approve or reject a leave request
// @route   PATCH /api/leaves/:id/review
// @access  Private/Admin
const reviewLeaveRequest = asyncHandler(async (req, res) => {
  const { status, reviewComment } = req.body;

  const leave = await LeaveRequest.findById(req.params.id);
  if (!leave) {
    throw new ApiError(404, 'Leave request not found.');
  }

  if (leave.status !== 'Pending') {
    throw new ApiError(400, `This leave request has already been ${leave.status.toLowerCase()}.`);
  }

  leave.status = status;
  leave.reviewedBy = req.user._id;
  leave.reviewedAt = new Date();
  leave.reviewComment = reviewComment ? reviewComment.trim() : '';

  await leave.save();

  const populated = await LeaveRequest.findById(leave._id)
    .populate({
      path: 'employee',
      select: 'employeeId fullName email designation department',
      populate: { path: 'department', select: 'name code' },
    })
    .populate('reviewedBy', 'name email role');

  return sendSuccess(res, 200, `Leave request ${status.toLowerCase()} successfully.`, populated);
});

// @desc    Cancel/delete a leave request
// @route   DELETE /api/leaves/:id
// @access  Private (Owning Employee if Pending, or Admin)
const deleteLeaveRequest = asyncHandler(async (req, res) => {
  const leave = await LeaveRequest.findById(req.params.id).populate('employee', 'user');
  if (!leave) {
    throw new ApiError(404, 'Leave request not found.');
  }

  const isOwner = leave.employee && leave.employee.user.toString() === req.user._id.toString();

  if (req.user.role !== 'admin') {
    if (!isOwner) {
      throw new ApiError(403, 'You do not have permission to delete this leave request.');
    }
    if (leave.status !== 'Pending') {
      throw new ApiError(400, 'Only pending leave requests can be cancelled.');
    }
  }

  await LeaveRequest.findByIdAndDelete(leave._id);

  return sendSuccess(res, 200, 'Leave request removed successfully.', { id: leave._id });
});

module.exports = {
  getLeaveRequests,
  getLeaveById,
  createLeaveRequest,
  reviewLeaveRequest,
  deleteLeaveRequest,
};
