const mongoose = require('mongoose');

const officeScheduleSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      unique: true,
      default: 'default',
      immutable: true,
    },
    // JS weekday numbers: 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
    workingDays: {
      type: [Number],
      default: [1, 2, 3, 4, 5],
      validate: {
        validator(days) {
          return (
            Array.isArray(days) &&
            days.length >= 1 &&
            days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)
          );
        },
        message: 'Working days must contain valid weekday numbers (0-6).',
      },
    },
    openTime: {
      type: String,
      default: '09:00',
      match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'Open time must be in HH:mm format.'],
    },
    closeTime: {
      type: String,
      default: '18:00',
      match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'Close time must be in HH:mm format.'],
    },
    halfDayOpenTime: {
      type: String,
      default: '09:00',
      match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'Half-day open time must be in HH:mm format.'],
    },
    halfDayCloseTime: {
      type: String,
      default: '13:30',
      match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'Half-day close time must be in HH:mm format.'],
    },
    timezone: {
      type: String,
      default: 'Asia/Kolkata',
    },
    lateGraceMinutes: {
      type: Number,
      default: 15,
      min: [0, 'Grace minutes cannot be negative.'],
      max: [180, 'Grace minutes cannot exceed 180.'],
    },
    earlyDepartureGraceMinutes: {
      type: Number,
      default: 15,
      min: [0, 'Grace minutes cannot be negative.'],
      max: [180, 'Grace minutes cannot exceed 180.'],
    },
    halfDayThresholdMinutes: {
      type: Number,
      default: 240, // 4 hours net work
      min: [30, 'Half-day threshold must be at least 30 minutes.'],
      max: [720, 'Half-day threshold cannot exceed 720 minutes.'],
    },
    fullDayThresholdMinutes: {
      type: Number,
      default: 480, // 8 hours target net work (9h office - 1h break)
      min: [60, 'Full-day threshold must be at least 60 minutes.'],
      max: [960, 'Full-day threshold cannot exceed 960 minutes.'],
    },
    standardBreakMinutes: {
      type: Number,
      default: 60, // 1 hour standard break allowance per day
      min: [0, 'Standard break minutes cannot be negative.'],
      max: [240, 'Standard break minutes cannot exceed 240 minutes.'],
    },
    overtimeAfterMinutes: {
      type: Number,
      default: 480, // Overtime starts after 8 hours net working time
      min: [60, 'Overtime threshold must be at least 60 minutes.'],
      max: [960, 'Overtime threshold cannot exceed 960 minutes.'],
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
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

module.exports = mongoose.model('OfficeSchedule', officeScheduleSchema);
