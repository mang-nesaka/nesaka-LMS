import { describe, expect, it } from 'vitest';
import {
  createExamBrowserToken,
  EXAMBRO_MAX_TOKEN_AGE_SECONDS,
  getExambroSecret,
  verifyExamBrowserRequest,
  verifyExamBrowserToken,
} from './exambro';

describe('exambro token and request verification', () => {
  const testSecret = 'unit-test-secret-key';
  const now = 1_800_000_000;

  it('accepts a valid freshly signed Exam Browser request', () => {
    const token = createExamBrowserToken('1.0', 'sec_nacc', now - 10, testSecret);
    const result = verifyExamBrowserRequest({
      userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 NesakaExambro/1.0',
      token,
      nowSec: now,
      secret: testSecret,
    });

    expect(result.valid).toBe(true);
    expect(result.appVersion).toBe('1.0');
    expect(result.flags).toBe('sec_nacc');
  });

  it('rejects requests from regular browsers without NesakaExambro user-agent', () => {
    const token = createExamBrowserToken('1.0', 'sec', now, testSecret);
    const result = verifyExamBrowserRequest({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36',
      token,
      nowSec: now,
      secret: testSecret,
    });

    expect(result.valid).toBe(false);
    expect(result.reason).toContain('APK Exam Browser');
  });

  it('rejects tampered signatures and expired tokens', () => {
    const valid = createExamBrowserToken('1.0', 'sec', now, testSecret);
    const tampered = valid.slice(0, -1) + (valid.endsWith('0') ? '1' : '0');
    expect(verifyExamBrowserToken(tampered, now, testSecret).valid).toBe(false);

    const expired = createExamBrowserToken(
      '1.0',
      'sec',
      now - EXAMBRO_MAX_TOKEN_AGE_SECONDS - 5,
      testSecret,
    );
    expect(verifyExamBrowserToken(expired, now, testSecret).valid).toBe(false);
  });

  it('requires a configured signing secret when no test secret is supplied', () => {
    const originalSecret = process.env.EXAMBRO_APP_SECRET;
    const originalDatabaseUrl = process.env.DATABASE_URL;
    delete process.env.EXAMBRO_APP_SECRET;
    delete process.env.DATABASE_URL;

    try {
      expect(() => getExambroSecret()).toThrow('EXAMBRO_APP_SECRET must contain at least 32 characters');
      process.env.EXAMBRO_APP_SECRET = 'too-short';
      expect(() => getExambroSecret()).toThrow('EXAMBRO_APP_SECRET must contain at least 32 characters');
    } finally {
      if (originalSecret === undefined) delete process.env.EXAMBRO_APP_SECRET;
      else process.env.EXAMBRO_APP_SECRET = originalSecret;
      if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = originalDatabaseUrl;
    }
  });
});
