import { beforeEach, describe, expect, it } from 'vitest';
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  recordFailedLoginAttempt,
  resetAllLoginRateLimits,
} from './rate-limit';

describe('login rate limiter', () => {
  beforeEach(() => {
    resetAllLoginRateLimits();
  });

  it('allows attempts below the email threshold and blocks at threshold', () => {
    const now = 1_700_000_000_000;
    for (let i = 0; i < 10; i++) {
      expect(checkLoginRateLimit('user@sekolah.com', '10.0.0.1', now).allowed).toBe(true);
      recordFailedLoginAttempt('user@sekolah.com', '10.0.0.1', now);
    }

    const blocked = checkLoginRateLimit('user@sekolah.com', '10.0.0.1', now + 1000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it('clears email limit after a successful login', () => {
    const now = 1_700_000_000_000;
    for (let i = 0; i < 10; i++) {
      recordFailedLoginAttempt('user@sekolah.com', '10.0.0.1', now);
    }
    expect(checkLoginRateLimit('user@sekolah.com', '10.0.0.1', now).allowed).toBe(false);

    clearLoginRateLimit('user@sekolah.com');
    expect(checkLoginRateLimit('user@sekolah.com', '10.0.0.1', now).allowed).toBe(true);
  });

  it('resets after the window expires', () => {
    const now = 1_700_000_000_000;
    for (let i = 0; i < 10; i++) {
      recordFailedLoginAttempt('user@sekolah.com', '10.0.0.1', now, 60_000);
    }
    expect(checkLoginRateLimit('user@sekolah.com', '10.0.0.1', now + 30_000).allowed).toBe(false);
    expect(checkLoginRateLimit('user@sekolah.com', '10.0.0.1', now + 60_001).allowed).toBe(true);
  });
});
