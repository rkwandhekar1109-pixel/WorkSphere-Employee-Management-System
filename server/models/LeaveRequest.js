const mongoose = require('mongoose');

const leaveRequestSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: [true, 'Employee is required.'],
      index: true,
    },
    leaveType: {
      type: String,
      enum: ['Sick', 'Casual', 'Annual', 'Emergency', 'Unpaid'],
      required: [true, 'Leave type is required.'],
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required.'],
    },
    endDate: {
      type: Date,
      required: [true, 'End date is required.'],
    },
    totalDays: {
      type: Number,
      required: true,
      min: [1, 'Leave duration must be at least 1 day.'],
    },
    reason: {
      type: String,
      required: [true, 'Reason for leave is required.'],
      trim: true,
      maxlength: [600, 'Reason cannot exceed 600 characters.'],
    },
    status: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Pending',
      index: true,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    reviewComment: {
      type: String,
      trim: true,
      maxlength: [400, 'Review comment cannot exceed 400 characters.'],
      default: '',
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

leaveRequestSchema.index({ createdAt: -1 });
leaveRequestSchema.index({ employee: 1, startDate: 1, endDate: 1 });

module.exports = mongoose.model('LeaveRequest', leaveRequestSchema);
