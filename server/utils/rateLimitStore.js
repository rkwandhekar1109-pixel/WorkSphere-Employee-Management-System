const mongoose = require('mongoose');
const RateLimitHit = require('../models/RateLimitHit');

const activeRedisClients = new Set();

/**
 * MongoDB-backed Store for express-rate-limit v7 using the shared Mongoose connection.
 * Compatible with multi-instance deployments sharing one MongoDB cluster without
 * requiring an additional Redis service or separate connection pool.
 */
class MongooseRateLimitStore {
  constructor(options = {}) {
    this.prefix = options.prefix || 'rl:';
    this.windowMs = options.windowMs || 15 * 60 * 1000;
    this.localKeys = false;
  }

  init(options) {
    if (options && options.windowMs) {
      this.windowMs = options.windowMs;
    }
  }

  prefixKey(key) {
    return `${this.prefix}${key}`;
  }

  async get(key) {
    const now = new Date();
    const doc = await RateLimitHit.findOne({
      key: this.prefixKey(key),
      resetTime: { $gt: now },
    }).lean();

    if (!doc) return undefined;
    return {
      totalHits: doc.totalHits,
      resetTime: new Date(doc.resetTime),
    };
  }

  async increment(key) {
    const prefixedKey = this.prefixKey(key);
    const now = new Date();
    const nextReset = new Date(now.getTime() + this.windowMs);

    // 1. Atomically increment an active (non-expired) window
    const updated = await RateLimitHit.findOneAndUpdate(
      { key: prefixedKey, resetTime: { $gt: now } },
      { $inc: { totalHits: 1 } },
      { new: true }
    );

    if (updated) {
      return {
        totalHits: updated.totalHits,
        resetTime: new Date(updated.resetTime),
      };
    }

    // 2. Initialize or reset an expired window
    try {
      const created = await RateLimitHit.findOneAndUpdate(
        { key: prefixedKey },
        { $set: { totalHits: 1, resetTime: nextReset } },
        { upsert: true, new: true }
      );
      return {
        totalHits: created.totalHits,
        resetTime: new Date(created.resetTime),
      };
    } catch (err) {
      // Handle rare concurrent upsert race (E11000) by incrementing the newly inserted doc
      if (err && err.code === 11000) {
        const retried = await RateLimitHit.findOneAndUpdate(
          { key: prefixedKey },
          { $inc: { totalHits: 1 } },
          { new: true }
        );
        if (retried) {
          return {
            totalHits: retried.totalHits,
            resetTime: new Date(retried.resetTime),
          };
        }
      }
      throw err;
    }
  }

  async decrement(key) {
    await RateLimitHit.updateOne(
      { key: this.prefixKey(key), totalHits: { $gt: 0 } },
      { $inc: { totalHits: -1 } }
    );
  }

  async resetKey(key) {
    await RateLimitHit.deleteOne({ key: this.prefixKey(key) });
  }
}

/**
 * Builds an express-rate-limit v7 store based on environment configuration.
 * - NODE_ENV === 'test': returns undefined (isolated in-memory store, no external handles).
 * - REDIS_URL set: uses rate-limit-redis + node-redis client.
 * - Otherwise: uses MongooseRateLimitStore backed by MongoDB.
 */
function createRateLimitStore({ prefix = 'rl:', env = process.env } = {}) {
  const nodeEnv = env.NODE_ENV || 'development';
  const requestedStore = (env.RATE_LIMIT_STORE || '').trim().toLowerCase();

  if (nodeEnv === 'test' || requestedStore === 'memory') {
    if (nodeEnv === 'production' && requestedStore === 'memory') {
      throw new Error(
        'RATE_LIMIT_STORE=memory is not allowed in production. Configure REDIS_URL or MongoDB rate-limit storage.'
      );
    }
    return undefined;
  }

  const redisUrl = (env.REDIS_URL || '').trim();
  if (redisUrl) {
    const { RedisStore } = require('rate-limit-redis');
    const { createClient } = require('redis');

    const client = createClient({ url: redisUrl });
    client.on('error', (err) => {
      console.error('[RateLimit] Redis client error:', err.message);
    });
    client.connect().catch((err) => {
      console.error('[RateLimit] Redis connection failed:', err.message);
      if (nodeEnv === 'production') {
        process.exitCode = 1;
      }
    });
    activeRedisClients.add(client);

    return new RedisStore({
      prefix,
      sendCommand: (...args) => client.sendCommand(args),
    });
  }

  if (requestedStore === 'redis') {
    throw new Error('RATE_LIMIT_STORE=redis requires REDIS_URL to be configured.');
  }

  if (nodeEnv === 'production' && mongoose.connection.readyState === 0 && !env.MONGO_URI) {
    throw new Error(
      'Production rate limiting requires a shared store (REDIS_URL or MongoDB via MONGO_URI).'
    );
  }

  return new MongooseRateLimitStore({ prefix });
}

async function closeRateLimitStores() {
  for (const client of activeRedisClients) {
    try {
      if (client.isOpen) {
        await client.quit();
      }
    } catch (_err) {
      // ignore close errors during shutdown
    }
    activeRedisClients.delete(client);
  }
}

module.exports = {
  MongooseRateLimitStore,
  createRateLimitStore,
  closeRateLimitStores,
};
