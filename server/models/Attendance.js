const mongoose = require('mongoose');

const breakIntervalSchema = new mongoose.Schema(
  {
    startTime: {
      type: Date,
      required: [true, 'Break start time is required.'],
    },
    endTime: {
      type: Date,
      default: null,
    },
    durationSeconds: {
      type: Number,
      default: 0,
      min: [0, 'Break duration cannot be negative.'],
    },
  },
  { _id: true }
);

const attendanceSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: [true, 'Employee is required.'],
    },
    date: {
      type: Date,
      required: [true, 'Attendance date is required.'],
    },
    status: {
      type: String,
      enum: ['Present', 'Absent', 'Half Day'],
      required: [true, 'Attendance status is required.'],
    },
    sessionState: {
      type: String,
      enum: ['Not Started', 'Working', 'On Break', 'Completed'],
      default: 'Not Started',
      index: true,
    },
    checkInAt: {
      type: Date,
      default: null,
    },
    checkOutAt: {
      type: Date,
      default: null,
    },
    checkInTime: {
      type: String,
      trim: true,
      maxlength: [10, 'Check-in time format is too long.'],
      default: '',
    },
    checkOutTime: {
      type: String,
      trim: true,
      maxlength: [10, 'Check-out time format is too long.'],
      default: '',
    },
    breaks: {
      type: [breakIntervalSchema],
      default: [],
    },
    totalDurationSeconds: {
      type: Number,
      default: 0,
      min: [0, 'Total duration cannot be negative.'],
    },
    totalBreakSeconds: {
      type: Number,
      default: 0,
      min: [0, 'Total break duration cannot be negative.'],
    },
    netWorkingSeconds: {
      type: Number,
      default: 0,
      min: [0, 'Net working duration cannot be negative.'],
    },
    isLate: {
      type: Boolean,
      default: false,
    },
    lateByMinutes: {
      type: Number,
      default: 0,
      min: [0, 'Late minutes cannot be negative.'],
    },
    isEarlyDeparture: {
      type: Boolean,
      default: false,
    },
    earlyByMinutes: {
      type: Number,
      default: 0,
      min: [0, 'Early departure minutes cannot be negative.'],
    },
    overtimeMinutes: {
      type: Number,
      default: 0,
      min: [0, 'Overtime minutes cannot be negative.'],
    },
    statusReason: {
      type: String,
      trim: true,
      maxlength: [300, 'Status reason cannot exceed 300 characters.'],
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [300, 'Notes cannot exceed 300 characters.'],
      default: '',
    },
    markedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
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

// Prevent duplicate attendance entries for the same employee on the same working date
attendanceSchema.index({ employee: 1, date: 1 }, { unique: true });
attendanceSchema.index({ date: -1 });

module.exports = mongoose.model('Attendance', attendanceSchema);
