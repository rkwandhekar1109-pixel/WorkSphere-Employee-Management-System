const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const authRoutes = require('./routes/authRoutes');
const employeeRoutes = require('./routes/employeeRoutes');
const departmentRoutes = require('./routes/departmentRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const leaveRoutes = require('./routes/leaveRoutes');
const profileRoutes = require('./routes/profileRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const inviteRoutes = require('./routes/inviteRoutes');
const holidayRoutes = require('./routes/holidayRoutes');
const accountRoutes = require('./routes/accountRoutes');
const payrollRoutes = require('./routes/payrollRoutes');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');
const ApiError = require('./utils/ApiError');
const { AVATARS_DIR, ensureAvatarsDir } = require('./utils/avatarUpload');

const app = express();

// Security headers (allow cross-origin avatar image loading between Vite dev port & API port)
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

// Serve uploaded profile pictures safely
ensureAvatarsDir();
app.use('/uploads/avatars', express.static(AVATARS_DIR, { fallthrough: true, index: false }));

// CORS configuration (read dynamically so env vars loaded after import are respected)
const getAllowedOrigins = () =>
  (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Allow server-to-server / Postman / test requests without an Origin header
      if (!origin) return callback(null, true);
      if (getAllowedOrigins().includes(origin)) return callback(null, true);
      return callback(new ApiError(403, `Origin ${origin} is not allowed by CORS policy.`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Request parsing with safe size limits
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// HTTP request logging (skip during automated tests)
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
}

// Health check endpoint
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'WorkSphere API is running.',
    data: {
      environment: process.env.NODE_ENV || 'development',
      timestamp: new Date().toISOString(),
    },
  });
});

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/leaves', leaveRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/invitations', inviteRoutes);
app.use('/api/holidays', holidayRoutes);
app.use('/api/accounts', accountRoutes);
app.use('/api/payroll', payrollRoutes);

// 404 & centralized error handlers
app.use(notFound);
app.use(errorHandler);

module.exports = app;
