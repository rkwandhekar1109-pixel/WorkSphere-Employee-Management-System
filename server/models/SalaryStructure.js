const mongoose = require('mongoose');

const salaryRevisionSchema = new mongoose.Schema(
  {
    basicSalary: { type: Number, required: true, min: 0 },
    hra: { type: Number, default: 0, min: 0 },
    otherAllowances: { type: Number, default: 0, min: 0 },
    bonus: { type: Number, default: 0, min: 0 },
    deductions: { type: Number, default: 0, min: 0 },
    grossSalary: { type: Number, required: true, min: 0 },
    netSalary: { type: Number, required: true, min: 0 },
    effectiveDate: { type: Date, required: true },
    remarks: { type: String, trim: true, maxlength: 300, default: '' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    updatedByName: { type: String, trim: true, default: '' },
    revisedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const salaryStructureSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: [true, 'Employee reference is required.'],
      unique: true,
    },
    basicSalary: {
      type: Number,
      required: [true, 'Basic salary is required.'],
      min: [0, 'Basic salary cannot be negative.'],
    },
    hra: {
      type: Number,
      default: 0,
      min: [0, 'HRA cannot be negative.'],
    },
    otherAllowances: {
      type: Number,
      default: 0,
      min: [0, 'Other allowances cannot be negative.'],
    },
    bonus: {
      type: Number,
      default: 0,
      min: [0, 'Bonus cannot be negative.'],
    },
    deductions: {
      type: Number,
      default: 0,
      min: [0, 'Deductions cannot be negative.'],
    },
    grossSalary: {
      type: Number,
      required: true,
      min: 0,
    },
    netSalary: {
      type: Number,
      required: true,
      min: 0,
    },
    effectiveDate: {
      type: Date,
      required: [true, 'Effective date is required.'],
    },
    remarks: {
      type: String,
      trim: true,
      maxlength: [300, 'Remarks cannot exceed 300 characters.'],
      default: '',
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    revisions: {
      type: [salaryRevisionSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

salaryStructureSchema.pre('validate', function computeTotals(next) {
  const basic = Number(this.basicSalary) || 0;
  const hra = Number(this.hra) || 0;
  const other = Number(this.otherAllowances) || 0;
  const bonus = Number(this.bonus) || 0;
  const deductions = Number(this.deductions) || 0;

  this.grossSalary = Math.round((basic + hra + other + bonus) * 100) / 100;
  this.netSalary = Math.round((this.grossSalary - deductions) * 100) / 100;

  if (this.netSalary < 0) {
    this.invalidate('deductions', 'Total deductions cannot exceed gross salary.');
  }
  next();
});

module.exports = mongoose.model('SalaryStructure', salaryStructureSchema);
