const mongoose = require('mongoose');

const employeeSchema = new mongoose.Schema(
  {
    employeeId: {
      type: String,
      required: [true, 'Employee ID is required.'],
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: [30, 'Employee ID cannot exceed 30 characters.'],
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Linked user account is required.'],
      unique: true,
    },
    fullName: {
      type: String,
      required: [true, 'Full name is required.'],
      trim: true,
      maxlength: [120, 'Full name cannot exceed 120 characters.'],
    },
    email: {
      type: String,
      required: [true, 'Email is required.'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address.'],
    },
    phone: {
      type: String,
      trim: true,
      maxlength: [25, 'Phone number cannot exceed 25 characters.'],
      default: '',
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: [true, 'Department is required.'],
      index: true,
    },
    designation: {
      type: String,
      required: [true, 'Designation is required.'],
      trim: true,
      maxlength: [100, 'Designation cannot exceed 100 characters.'],
    },
    joiningDate: {
      type: Date,
      required: [true, 'Joining date is required.'],
    },
    employmentStatus: {
      type: String,
      enum: ['Active', 'Inactive', 'On Leave'],
      default: 'Active',
      index: true,
    },
    address: {
      type: String,
      trim: true,
      maxlength: [300, 'Address cannot exceed 300 characters.'],
      default: '',
    },
    dateOfBirth: {
      type: Date,
      default: null,
    },
    emergencyContact: {
      type: String,
      trim: true,
      maxlength: [120, 'Emergency contact cannot exceed 120 characters.'],
      default: '',
    },
    bio: {
      type: String,
      trim: true,
      maxlength: [500, 'Bio cannot exceed 500 characters.'],
      default: '',
    },
    avatarUrl: {
      type: String,
      trim: true,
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

employeeSchema.index({ fullName: 1 });
employeeSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Employee', employeeSchema);
