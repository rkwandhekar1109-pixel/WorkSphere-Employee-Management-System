const nodemailer = require('nodemailer');

/**
 * In-memory last-sent test hook ONLY populated when NODE_ENV === 'test'.
 * Never exposed through any HTTP endpoint.
 */
let lastTestEmail = null;

const getLastTestEmail = () => (process.env.NODE_ENV === 'test' ? lastTestEmail : null);
const clearLastTestEmail = () => {
  lastTestEmail = null;
};

const isSmtpConfigured = () =>
  Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

const createTransporter = () =>
  nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: String(process.env.SMTP_SECURE).toLowerCase() === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

/**
 * Sends a 6-digit password reset OTP email.
 * - Uses SMTP (Nodemailer) when configured in .env.
 * - In local development without SMTP, logs a clear notice to server console ONLY (never returns OTP in API JSON).
 * - In production without SMTP, throws an error so the caller knows email delivery isn't configured.
 */
const sendPasswordResetOtpEmail = async ({ to, name, otp, expiresMinutes = 5, portalLabel = 'WorkSphere' }) => {
  const subject = `Your ${portalLabel} Password Reset OTP`;
  const text = [
    `Hello ${name || 'User'},`,
    '',
    `Your one-time password (OTP) to reset your ${portalLabel} password is: ${otp}`,
    '',
    `This OTP expires in ${expiresMinutes} minutes.`,
    'If you did not request a password reset, you can safely ignore this email.',
  ].join('\n');

  if (process.env.NODE_ENV === 'test') {
    lastTestEmail = { to, subject, otp, expiresMinutes, sentAt: new Date() };
    return { delivered: true, mode: 'test' };
  }

  if (isSmtpConfigured()) {
    const transporter = createTransporter();
    await transporter.sendMail({
      from: process.env.SMTP_FROM || '"WorkSphere HR" <no-reply@worksphere.local>',
      to,
      subject,
      text,
    });
    return { delivered: true, mode: 'smtp' };
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('Email service (SMTP) is not configured on the server.');
  }

  // Local development fallback (console only — never returned in HTTP response)
  console.log(`\n[DEV EMAIL - SMTP not configured] Password Reset OTP for ${to}: ${otp} (expires in ${expiresMinutes} min)\n`);
  return { delivered: true, mode: 'console-dev' };
};

module.exports = {
  isSmtpConfigured,
  sendPasswordResetOtpEmail,
  getLastTestEmail,
  clearLastTestEmail,
};
