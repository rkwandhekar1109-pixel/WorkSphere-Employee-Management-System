const mongoose = require('mongoose');

const payrollAuditSchema = new mongoose.Schema(
  {
    action: { type: String, required: true, trim: true },
    status: { type: String, required: true, enum: ['Pending', 'Processed', 'Paid'] },
    note: { type: String, trim: true, default: '' },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    actorName: { type: String, trim: true, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: true }
);

const payrollSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: [true, 'Employee reference is required.'],
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
    },
    month: {
      type: Number,
      required: [true, 'Payroll month is required.'],
      min: 1,
      max: 12,
    },
    year: {
      type: Number,
      required: [true, 'Payroll year is required.'],
      min: 2000,
      max: 2100,
    },
    basicSalary: { type: Number, required: true, min: 0 },
    hra: { type: Number, default: 0, min: 0 },
    otherAllowances: { type: Number, default: 0, min: 0 },
    bonus: { type: Number, default: 0, min: 0 },
    deductions: { type: Number, default: 0, min: 0 },
    grossSalary: { type: Number, required: true, min: 0 },
    netPayableSalary: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['Pending', 'Processed', 'Paid'],
      default: 'Pending',
    },
    paymentDate: {
      type: Date,
      default: null,
    },
    paymentReference: {
      type: String,
      trim: true,
      maxlength: [100, 'Payment reference cannot exceed 100 characters.'],
      default: '',
    },
    remarks: {
      type: String,
      trim: true,
      maxlength: [300, 'Remarks cannot exceed 300 characters.'],
      default: '',
    },
    generatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    processedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    processedAt: {
      type: Date,
      default: null,
    },
    paidBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    paidAt: {
      type: Date,
      default: null,
    },
    auditHistory: {
      type: [payrollAuditSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate payroll generation for the same employee, month, and year
payrollSchema.index({ employee: 1, month: 1, year: 1 }, { unique: true });
payrollSchema.index({ year: -1, month: -1, status: 1 });

module.exports = mongoose.model('Payroll', payrollSchema);
