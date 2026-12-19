const crypto = require('crypto');
const mongoose = require('mongoose');

const revokedTokenSchema = new mongoose.Schema(
  {
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

// Automatically purge expired revoked tokens once their JWT expiry passes
revokedTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

revokedTokenSchema.statics.hashToken = function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
};

module.exports = mongoose.model('RevokedToken', revokedTokenSchema);
