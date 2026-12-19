const mongoose = require('mongoose');

const departmentSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Department name is required.'],
      unique: true,
      trim: true,
      maxlength: [80, 'Department name cannot exceed 80 characters.'],
    },
    code: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: [12, 'Department code cannot exceed 12 characters.'],
      default: '',
    },
    description: {
      type: String,
      trim: true,
      maxlength: [400, 'Description cannot exceed 400 characters.'],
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

module.exports = mongoose.model('Department', departmentSchema);
