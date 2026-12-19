const mongoose = require('mongoose');

const holidaySchema = new mongoose.Schema(
  {
    date: {
      type: Date,
      required: [true, 'Holiday date is required.'],
      unique: true,
    },
    year: {
      type: Number,
      required: [true, 'Holiday year is required.'],
      min: [2000, 'Year must be 2000 or later.'],
      max: [2100, 'Year must be 2100 or earlier.'],
      index: true,
    },
    nameEn: {
      type: String,
      required: [true, 'English holiday name is required.'],
      trim: true,
      maxlength: [120, 'Holiday name cannot exceed 120 characters.'],
    },
    nameMr: {
      type: String,
      trim: true,
      maxlength: [120, 'Marathi holiday name cannot exceed 120 characters.'],
      default: '',
    },
    type: {
      type: String,
      enum: ['Full Day Holiday', 'Half Day Holiday', 'Optional Holiday', 'Special Working Day'],
      required: [true, 'Holiday type is required.'],
      default: 'Full Day Holiday',
    },
    category: {
      type: String,
      enum: [
        'National Holiday',
        'Official Public Holiday',
        'Company Holiday',
        'Optional Festival',
        'Special Working Day',
      ],
      default: 'Official Public Holiday',
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters.'],
      default: '',
    },
    isPublished: {
      type: Boolean,
      default: true,
      index: true,
    },
    isProvisional: {
      type: Boolean,
      default: true,
    },
    halfDayOpenTime: {
      type: String,
      trim: true,
      default: '',
    },
    halfDayCloseTime: {
      type: String,
      trim: true,
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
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

holidaySchema.index({ year: 1, date: 1 });

module.exports = mongoose.model('Holiday', holidaySchema);
