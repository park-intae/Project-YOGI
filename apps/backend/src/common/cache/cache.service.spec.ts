import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { CacheService } from './cache.service';

describe('CacheService', () => {
  const originalEnv = process.env.NODE_ENV;

  beforeEach(() => {
    process.env.NODE_ENV = 'production';
  });

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
  });

  it('should store and retrieve cached values in memory when REDIS_URL is not set', async () => {
    const cache = new CacheService();
    await cache.set('plans:active', [{ id: 1, planName: 'Test Plan' }], 60);

    const hit = await cache.get<any[]>('plans:active');
    expect(hit).toEqual([{ id: 1, planName: 'Test Plan' }]);

    await cache.del('plans:active');
    const miss = await cache.get<any[]>('plans:active');
    expect(miss).toBeNull();
  });

  it('should return null when cache entry is expired', async () => {
    const cache = new CacheService();
    await cache.set('expired:key', { ok: true }, -1);

    const result = await cache.get('expired:key');
    expect(result).toBeNull();
  });
});
