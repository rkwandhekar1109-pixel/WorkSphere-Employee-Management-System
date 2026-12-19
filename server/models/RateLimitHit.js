const mongoose = require('mongoose');

const rateLimitHitSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    totalHits: {
      type: Number,
      required: true,
      default: 0,
    },
    resetTime: {
      type: Date,
      required: true,
    },
  },
  { timestamps: false }
);

// Automatically expire rate-limit windows in MongoDB
rateLimitHitSchema.index({ resetTime: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('RateLimitHit', rateLimitHitSchema);
