const dotenv = require('dotenv');

// Load environment variables BEFORE importing app/routes so middleware sees .env values
dotenv.config();

const mongoose = require('mongoose');
const connectDB = require('./config/db');
const app = require('./app');
const { closeRateLimitStores } = require('./utils/rateLimitStore');

const PORT = Number(process.env.PORT) || 5000;

const startServer = async () => {
  if (!process.env.JWT_SECRET) {
    console.error('Fatal error: JWT_SECRET environment variable is not set.');
    process.exit(1);
  }

  try {
    await connectDB();

    const server = app.listen(PORT, () => {
      console.log(`WorkSphere server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
    });

    const shutdown = async (signal) => {
      console.log(`\n${signal} received. Shutting down gracefully...`);
      server.close(async () => {
        await closeRateLimitStores();
        await mongoose.connection.close();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
};

startServer();
