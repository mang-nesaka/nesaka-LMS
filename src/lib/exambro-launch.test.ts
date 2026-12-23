import { describe, expect, it } from 'vitest';
import { createExamLaunchTicket, hashExamLaunchTicket } from './exambro-launch';

describe('Exam Browser launch tickets', () => {
  it('creates unique opaque tickets and stores only a SHA-256 digest', () => {
    const first = createExamLaunchTicket(new Date('2026-01-01T00:00:00.000Z'));
    const second = createExamLaunchTicket(new Date('2026-01-01T00:00:00.000Z'));

    expect(first.token).not.toBe(second.token);
    expect(first.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(first.tokenHash).toBe(hashExamLaunchTicket(first.token));
    expect(first.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(first.tokenHash).not.toBe(first.token);
    expect(first.expiresAt.toISOString()).toBe('2026-01-01T00:02:00.000Z');
  });
});
