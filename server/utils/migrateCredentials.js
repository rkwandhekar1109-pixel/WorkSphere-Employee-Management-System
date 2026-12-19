/**
 * Safe, idempotent MongoDB backup & credential migration script for WorkSphere.
 *
 * Actions performed:
 * 1. Checks `migration_meta` to prevent accidental re-execution.
 * 2. Backs up ALL collections to gitignored `server/backups/backup-<timestamp>.json`.
 * 3. Updates the Admin login email to `admin@gmail.com` with a new random bcrypt-hashed password
 *    and sets `forcePasswordChange = true` (preserving previous email in `verifiedEmail`).
 * 4. Updates every Employee login email to unique `<firstname>@gmail.com` with a unique `username`,
 *    preserves original email in `verifiedEmail`, sets `isGeneratedLogin = true`, generates a
 *    UNIQUE strong temporary password per employee (bcrypt-hashed), and sets `forcePasswordChange = true`.
 * 5. Writes one-time initial credentials to gitignored `server/backups/initial-credentials.txt`.
 *
 * Preserves 100% of employee IDs, departments, attendance records, leave history, and avatars.
 */
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const { generateStrongTempPassword } = require('../controllers/accountController');

dotenv.config();

const MIGRATION_KEY = 'credentials_v1';
const BACKUPS_DIR = path.join(__dirname, '..', 'backups');

const sanitizeFirstName = (fullName = '') => {
  const first = String(fullName).trim().split(/\s+/)[0] || 'employee';
  const cleaned = first.toLowerCase().replace(/[^a-z0-9]/g, '');
  return cleaned || 'employee';
};

const runMigration = async () => {
  await connectDB();
  const db = mongoose.connection.db;

  // 1. Idempotency check
  const existingMeta = await db.collection('migration_meta').findOne({ key: MIGRATION_KEY });
  if (existingMeta) {
    console.log(
      `Migration "${MIGRATION_KEY}" was already completed at ${existingMeta.completedAt}. No changes made.`
    );
    await mongoose.connection.close();
    return;
  }

  // 2. Full database backup BEFORE modifying any record
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }

  const collections = await db.listCollections().toArray();
  const backupData = {
    createdAt: new Date().toISOString(),
    database: db.databaseName,
    collections: {},
  };
  for (const col of collections) {
    backupData.collections[col.name] = await db.collection(col.name).find({}).toArray();
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFile = path.join(BACKUPS_DIR, `backup-${stamp}.json`);
  fs.writeFileSync(backupFile, JSON.stringify(backupData, null, 2), 'utf8');
  console.log(`Database backup created: ${backupFile}`);

  const credentialLines = [
    'WORKSPHERE INITIAL CREDENTIALS REPORT (LOCAL ONLY - GITIGNORED - DELETE AFTER SHARING)',
    `Generated: ${new Date().toISOString()}`,
    `Backup file: ${backupFile}`,
    'Every user MUST change their temporary password on first login.',
    '',
    'ROLE      | NAME                | LOGIN EMAIL              | USERNAME   | PREVIOUS/VERIFIED EMAIL        | TEMP PASSWORD',
    '----------|---------------------|--------------------------|------------|--------------------------------|---------------',
  ];

  const usedEmails = new Set();
  const usedUsernames = new Set();
  const results = { adminUpdated: 0, employeesUpdated: 0, skipped: [] };

  // 3. Migrate Admin account -> admin@gmail.com
  const admins = await User.find({ role: 'admin' }).sort({ createdAt: 1 });
  for (let i = 0; i < admins.length; i += 1) {
    const admin = admins[i];
    const targetEmail = i === 0 ? 'admin@gmail.com' : `admin${i + 1}@gmail.com`;
    const targetUsername = i === 0 ? 'admin' : `admin${i + 1}`;
    const prevEmail = admin.email;

    const emailConflict = await User.findOne({ email: targetEmail, _id: { $ne: admin._id } });
    if (emailConflict) {
      results.skipped.push({ id: admin._id.toString(), email: prevEmail, reason: `${targetEmail} already exists` });
      continue;
    }

    const tempPassword = generateStrongTempPassword();
    if (!admin.verifiedEmail && prevEmail !== targetEmail) {
      admin.verifiedEmail = prevEmail;
    }
    admin.email = targetEmail;
    admin.username = targetUsername;
    admin.isGeneratedLogin = false;
    admin.password = tempPassword;
    admin.forcePasswordChange = true;
    admin.isActive = true;
    admin.tokenVersion = (admin.tokenVersion || 0) + 1;
    admin.passwordChangedAt = new Date();
    await admin.save();

    usedEmails.add(targetEmail);
    usedUsernames.add(targetUsername);
    results.adminUpdated += 1;

    credentialLines.push(
      `ADMIN     | ${admin.name.padEnd(19)} | ${targetEmail.padEnd(24)} | ${targetUsername.padEnd(10)} | ${(admin.verifiedEmail || prevEmail).padEnd(30)} | ${tempPassword}`
    );
  }

  // 4. Migrate Employee accounts -> unique <firstname>@gmail.com
  const employees = await User.find({ role: 'employee' }).sort({ createdAt: 1 });
  for (const emp of employees) {
    const prevEmail = emp.email;
    const base = sanitizeFirstName(emp.name);
    let candidateUser = base;
    let candidateEmail = `${candidateUser}@gmail.com`;
    let suffix = 2;

    while (usedEmails.has(candidateEmail) || usedUsernames.has(candidateUser)) {
      candidateUser = `${base}${suffix}`;
      candidateEmail = `${candidateUser}@gmail.com`;
      suffix += 1;
    }

    const dbConflict = await User.findOne({ email: candidateEmail, _id: { $ne: emp._id } });
    if (dbConflict) {
      results.skipped.push({ id: emp._id.toString(), email: prevEmail, reason: `${candidateEmail} already exists in DB` });
      continue;
    }

    const tempPassword = generateStrongTempPassword();
    if (!emp.verifiedEmail) {
      emp.verifiedEmail = prevEmail;
    }
    emp.email = candidateEmail;
    emp.username = candidateUser;
    emp.isGeneratedLogin = true;
    emp.emailVerified = false;
    emp.password = tempPassword;
    emp.forcePasswordChange = true;
    emp.tokenVersion = (emp.tokenVersion || 0) + 1;
    emp.passwordChangedAt = new Date();
    await emp.save();

    usedEmails.add(candidateEmail);
    usedUsernames.add(candidateUser);
    results.employeesUpdated += 1;

    credentialLines.push(
      `EMPLOYEE  | ${emp.name.padEnd(19)} | ${candidateEmail.padEnd(24)} | ${candidateUser.padEnd(10)} | ${emp.verifiedEmail.padEnd(30)} | ${tempPassword}`
    );
  }

  const credsFile = path.join(BACKUPS_DIR, 'initial-credentials.txt');
  fs.writeFileSync(credsFile, `${credentialLines.join('\n')}\n`, 'utf8');

  // 5. Record migration completion metadata
  await db.collection('migration_meta').insertOne({
    key: MIGRATION_KEY,
    completedAt: new Date(),
    backupFile,
    adminUpdated: results.adminUpdated,
    employeesUpdated: results.employeesUpdated,
    skippedCount: results.skipped.length,
  });

  console.log(`Migration complete! Admin updated: ${results.adminUpdated}, Employees updated: ${results.employeesUpdated}, Skipped: ${results.skipped.length}`);
  console.log(`Initial credentials saved locally (gitignored): ${credsFile}`);
  if (results.skipped.length > 0) {
    console.log('Skipped accounts:', results.skipped);
  }

  await mongoose.connection.close();
};

runMigration().catch(async (err) => {
  console.error('Migration failed:', err.message);
  await mongoose.connection.close();
  process.exit(1);
});
