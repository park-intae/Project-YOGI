import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

interface MemoryCacheEntry {
  value: string;
  expiresAt: number;
}

@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private readonly memoryCache = new Map<string, MemoryCacheEntry>();
  private redisClient: Redis | null = null;
  private readonly isTestEnv: boolean;

  constructor(private readonly configService?: ConfigService) {
    this.isTestEnv = process.env.NODE_ENV === 'test';
    const redisUrl =
      this.configService?.get<string>('REDIS_URL') || process.env.REDIS_URL;

    if (redisUrl && !this.isTestEnv) {
      this.redisClient = new Redis(redisUrl, {
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        lazyConnect: true,
      });
      this.redisClient.on('error', (err) => {
        this.logger.warn(`Redis error (falling back to memory): ${err.message}`);
      });
      this.redisClient.connect().catch((err) => {
        this.logger.warn(
          `Redis initial connect failed (using memory cache): ${err.message}`,
        );
      });
    }
  }

  async onModuleDestroy() {
    if (this.redisClient) {
      await this.redisClient.quit().catch(() => undefined);
    }
  }

  async get<T>(key: string): Promise<T | null> {
    if (this.isTestEnv) return null;

    if (this.redisClient && this.redisClient.status === 'ready') {
      try {
        const raw = await this.redisClient.get(key);
        if (raw) return JSON.parse(raw) as T;
      } catch {
        // Fallback to in-memory cache
      }
    }

    const entry = this.memoryCache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.memoryCache.delete(key);
      return null;
    }
    return JSON.parse(entry.value) as T;
  }

  async set(key: string, value: unknown, ttlSeconds = 300): Promise<void> {
    if (this.isTestEnv) return;

    const serialized = JSON.stringify(value);
    this.memoryCache.set(key, {
      value: serialized,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });

    if (this.redisClient && this.redisClient.status === 'ready') {
      try {
        await this.redisClient.set(key, serialized, 'EX', ttlSeconds);
      } catch {
        // Memory cache already updated
      }
    }
  }

  async del(key: string): Promise<void> {
    this.memoryCache.delete(key);
    if (this.redisClient && this.redisClient.status === 'ready') {
      try {
        await this.redisClient.del(key);
      } catch {
        // Ignore Redis delete failure
      }
    }
  }
}
