const mongoose = require('mongoose');

/**
 * Tracks consecutive failed login attempts and progressive temporary lockouts in MongoDB.
 * Kept in its own collection so User documents (emails, passwords, hashes) are never modified.
 * TTL index automatically cleans up stale records after `expiresAt`.
 */
const loginAttemptSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    failedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    windowStartAt: {
      type: Date,
      default: Date.now,
    },
    // 0 = none, 1 = 5m, 2 = 15m, 3 = 30m (max cap — never permanently locked)
    lockoutLevel: {
      type: Number,
      default: 0,
      min: 0,
      max: 3,
    },
    lockedUntil: {
      type: Date,
      default: null,
    },
    lastFailedAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expireAfterSeconds: 0 },
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('LoginAttempt', loginAttemptSchema);
