const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const ApiError = require('./ApiError');

const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const AVATARS_DIR = path.join(__dirname, '..', 'uploads', 'avatars');

const ensureAvatarsDir = () => {
  if (!fs.existsSync(AVATARS_DIR)) {
    fs.mkdirSync(AVATARS_DIR, { recursive: true });
  }
};

/**
 * Verifies real image file magic bytes to reject spoofed extensions / non-image payloads.
 */
const detectImageExtensionFromMagic = (buffer) => {
  if (!buffer || buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return '.jpg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return '.png';
  }

  // WEBP: "RIFF"...."WEBP"
  const riff = buffer.slice(0, 4).toString('ascii');
  const webp = buffer.slice(8, 12).toString('ascii');
  if (riff === 'RIFF' && webp === 'WEBP') {
    return '.webp';
  }

  return null;
};

const storage = multer.memoryStorage();

const avatarMulter = multer({
  storage,
  limits: {
    fileSize: MAX_AVATAR_BYTES,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();

    if (!ALLOWED_MIME_TYPES.has(mime) || !ALLOWED_EXTENSIONS.has(ext)) {
      return cb(
        new ApiError(400, 'Invalid image format. Only JPG, JPEG, PNG, and WEBP files are allowed.')
      );
    }
    return cb(null, true);
  },
});

/**
 * Express middleware wrapper that converts Multer errors into clean ApiError responses.
 */
const uploadAvatarMiddleware = (req, res, next) => {
  avatarMulter.single('avatar')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new ApiError(400, 'Profile picture must be 5 MB or smaller.'));
      }
      return next(new ApiError(400, `Upload error: ${err.message}`));
    }
    return next(err);
  });
};

/**
 * Validates magic bytes, persists avatar buffer to server/uploads/avatars, and returns its URL path.
 */
const saveAvatarFile = (file) => {
  if (!file || !file.buffer) {
    throw new ApiError(400, 'Please select an image file to upload.');
  }

  const verifiedExt = detectImageExtensionFromMagic(file.buffer);
  if (!verifiedExt) {
    throw new ApiError(
      400,
      'Uploaded file is not a valid JPG, PNG, or WEBP image.'
    );
  }

  ensureAvatarsDir();
  const filename = `${crypto.randomUUID()}${verifiedExt}`;
  const fullPath = path.join(AVATARS_DIR, filename);
  fs.writeFileSync(fullPath, file.buffer);

  return `/uploads/avatars/${filename}`;
};

/**
 * Safely deletes a previously uploaded local avatar file (ignores missing files & path traversal).
 */
const deleteAvatarFile = (avatarUrl) => {
  if (!avatarUrl || typeof avatarUrl !== 'string') return;
  if (!avatarUrl.startsWith('/uploads/avatars/')) return;

  const basename = path.basename(avatarUrl);
  const target = path.join(AVATARS_DIR, basename);
  if (!target.startsWith(AVATARS_DIR)) return;

  try {
    if (fs.existsSync(target)) {
      fs.unlinkSync(target);
    }
  } catch {
    // Non-fatal cleanup error
  }
};

module.exports = {
  AVATARS_DIR,
  MAX_AVATAR_BYTES,
  ensureAvatarsDir,
  uploadAvatarMiddleware,
  saveAvatarFile,
  deleteAvatarFile,
};
