const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS_PER_EMAIL = 10;
const MAX_ATTEMPTS_PER_IP = 20;

interface AttemptRecord {
  count: number;
  resetAt: number;
}

const globalForRateLimit = globalThis as unknown as {
  loginAttemptStore?: Map<string, AttemptRecord>;
};

function getStore(): Map<string, AttemptRecord> {
  if (!globalForRateLimit.loginAttemptStore) {
    globalForRateLimit.loginAttemptStore = new Map<string, AttemptRecord>();
  }
  return globalForRateLimit.loginAttemptStore;
}

function pruneExpired(store: Map<string, AttemptRecord>, now: number) {
  for (const [key, record] of store.entries()) {
    if (record.resetAt <= now) {
      store.delete(key);
    }
  }
}

function checkKeyLimit(
  store: Map<string, AttemptRecord>,
  key: string,
  maxAttempts: number,
  now: number,
): number | null {
  const record = store.get(key);
  if (!record || record.resetAt <= now) {
    return null;
  }
  if (record.count >= maxAttempts) {
    return Math.max(1, Math.ceil((record.resetAt - now) / 1000));
  }
  return null;
}

function incrementKey(
  store: Map<string, AttemptRecord>,
  key: string,
  now: number,
  windowMs: number,
) {
  const existing = store.get(key);
  if (!existing || existing.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  existing.count += 1;
}

export interface RateLimitCheckResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export function checkLoginRateLimit(
  email: string,
  ip: string,
  now: number = Date.now(),
): RateLimitCheckResult {
  const store = getStore();
  pruneExpired(store, now);

  const emailWait = email
    ? checkKeyLimit(store, `email:${email}`, MAX_ATTEMPTS_PER_EMAIL, now)
    : null;
  const ipWait =
    ip && ip !== 'unknown'
      ? checkKeyLimit(store, `ip:${ip}`, MAX_ATTEMPTS_PER_IP, now)
      : null;

  const retryAfterSeconds = Math.max(emailWait ?? 0, ipWait ?? 0);
  return {
    allowed: retryAfterSeconds === 0,
    retryAfterSeconds,
  };
}

export function recordFailedLoginAttempt(
  email: string,
  ip: string,
  now: number = Date.now(),
  windowMs: number = WINDOW_MS,
) {
  const store = getStore();
  pruneExpired(store, now);

  if (email) {
    incrementKey(store, `email:${email}`, now, windowMs);
  }
  if (ip && ip !== 'unknown') {
    incrementKey(store, `ip:${ip}`, now, windowMs);
  }
}

export function clearLoginRateLimit(email: string) {
  if (!email) return;
  getStore().delete(`email:${email}`);
}

export function resetAllLoginRateLimits() {
  getStore().clear();
}
