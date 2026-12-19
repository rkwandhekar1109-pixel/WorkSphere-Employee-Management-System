/**
 * Idempotent Demo Admin creation utility for Frigga Cloud evaluation.
 *
 * Usage:
 *   $env:DEMO_ADMIN_PASSWORD='WorkSphere@Demo123'; npm run seed:demo-admin
 *
 * Safety guarantees:
 *   - Never modifies, overwrites, or deletes any existing Admin account.
 *   - Reads password from DEMO_ADMIN_PASSWORD environment variable (never hardcoded).
 *   - Relies on UserSchema pre-save bcrypt hashing and prevents duplicates.
 */
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');

dotenv.config();

const run = async () => {
  const demoEmail = (process.env.DEMO_ADMIN_EMAIL || 'demo.admin@worksphere.com')
    .trim()
    .toLowerCase();
  const demoPassword = process.env.DEMO_ADMIN_PASSWORD || '';
  const demoName = (process.env.DEMO_ADMIN_NAME || 'Demo Admin (Frigga Cloud)').trim();

  if (!demoEmail || !demoPassword) {
    console.error(
      'Error: DEMO_ADMIN_PASSWORD environment variable is required to create the Demo Admin.'
    );
    process.exit(1);
  }

  if (demoPassword.length < 8) {
    console.error('Error: DEMO_ADMIN_PASSWORD must be at least 8 characters long.');
    process.exit(1);
  }

  try {
    await connectDB();

    const existing = await User.findOne({ email: demoEmail });
    if (existing) {
      console.log(`Demo Admin already exists (${existing.email}, role=${existing.role}). No changes made.`);
      return;
    }

    const created = await User.create({
      name: demoName,
      email: demoEmail,
      verifiedEmail: demoEmail,
      emailVerified: true,
      password: demoPassword,
      role: 'admin',
      isActive: true,
      forcePasswordChange: false,
      isDemoAdmin: true,
    });

    console.log(`Created separate Demo Admin account: ${created.email} (role=${created.role}, id=${created._id})`);
  } catch (err) {
    console.error('Failed to create Demo Admin:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
};

run();
