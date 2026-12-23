import { createHash, randomBytes } from 'node:crypto';

export const EXAMBRO_LAUNCH_TICKET_TTL_MS = 2 * 60 * 1000;

export function createExamLaunchTicket(now = new Date()) {
  const token = randomBytes(32).toString('base64url');
  return {
    token,
    tokenHash: hashExamLaunchTicket(token),
    expiresAt: new Date(now.getTime() + EXAMBRO_LAUNCH_TICKET_TTL_MS),
  };
}

export function hashExamLaunchTicket(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
