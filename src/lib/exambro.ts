import { createHmac, timingSafeEqual } from 'node:crypto';

export const EXAMBRO_COOKIE_NAME = 'nesaka_exambro_token';
export const EXAMBRO_HEADER_NAME = 'x-nesaka-exambro-token';
export const EXAMBRO_USER_AGENT_MARKER = 'NesakaExambro/';
export const EXAMBRO_MAX_TOKEN_AGE_SECONDS = 8 * 60 * 60;
export const EXAMBRO_MAX_CLOCK_SKEW_SECONDS = 120;

export function isExambroSecretConfigured(): boolean {
  return (process.env.EXAMBRO_APP_SECRET?.length ?? 0) >= 32;
}

export function getExambroSecret(): string {
  const secret = process.env.EXAMBRO_APP_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('EXAMBRO_APP_SECRET must contain at least 32 characters to verify Exam Browser sessions.');
  }
  return secret;
}

export function createExamBrowserToken(
  appVersion: string = '1.0',
  flags: string = 'sec',
  timestampSec: number = Math.floor(Date.now() / 1000),
  secret: string = getExambroSecret(),
): string {
  const safeVersion = appVersion.replace(/[^a-zA-Z0-9._-]/g, '') || '1.0';
  const safeFlags = flags.replace(/[^a-zA-Z0-9_-]/g, '') || 'sec';
  const payload = `${timestampSec}.${safeVersion}.${safeFlags}`;
  const sig = createHmac('sha256', secret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export interface ExamBrowserVerificationResult {
  valid: boolean;
  reason?: string;
  appVersion?: string;
  flags?: string;
}

export function verifyExamBrowserToken(
  token: string | null | undefined,
  nowSec: number = Math.floor(Date.now() / 1000),
  secret: string = getExambroSecret(),
): ExamBrowserVerificationResult {
  if (!token || typeof token !== 'string') {
    return { valid: false, reason: 'Token Exam Browser tidak ditemukan.' };
  }

  const parts = token.trim().split('.');
  if (parts.length < 4) {
    return { valid: false, reason: 'Format token Exam Browser tidak valid.' };
  }

  const tsRaw = parts[0];
  const providedSig = parts[parts.length - 1];
  const flags = parts[parts.length - 2];
  const appVersion = parts.slice(1, -2).join('.');
  const ts = Number.parseInt(tsRaw, 10);
  if (!Number.isFinite(ts) || !/^\d+$/.test(tsRaw)) {
    return { valid: false, reason: 'Timestamp token Exam Browser tidak valid.' };
  }

  if (ts > nowSec + EXAMBRO_MAX_CLOCK_SKEW_SECONDS) {
    return { valid: false, reason: 'Jam perangkat tidak sinkron. Periksa pengaturan waktu otomatis HP.' };
  }

  if (nowSec - ts > EXAMBRO_MAX_TOKEN_AGE_SECONDS) {
    return { valid: false, reason: 'Sesi token Exam Browser kedaluwarsa. Muat ulang aplikasi Exam Browser.' };
  }

  if (!/^[a-f0-9]{64}$/i.test(providedSig)) {
    return { valid: false, reason: 'Tanda tangan token Exam Browser tidak valid.' };
  }

  const payload = `${tsRaw}.${appVersion}.${flags}`;
  const expectedSig = createHmac('sha256', secret).update(payload).digest('hex');

  const expectedBuf = Buffer.from(expectedSig, 'hex');
  const providedBuf = Buffer.from(providedSig.toLowerCase(), 'hex');
  if (expectedBuf.length !== providedBuf.length || !timingSafeEqual(expectedBuf, providedBuf)) {
    return { valid: false, reason: 'Verifikasi keaslian aplikasi Exam Browser gagal.' };
  }

  return { valid: true, appVersion, flags };
}

export function verifyExamBrowserRequest(options: {
  userAgent: string | null | undefined;
  token: string | null | undefined;
  nowSec?: number;
  secret?: string;
}): ExamBrowserVerificationResult {
  const ua = options.userAgent ?? '';
  if (!ua.includes(EXAMBRO_USER_AGENT_MARKER)) {
    return {
      valid: false,
      reason: 'Ujian ini wajib dibuka menggunakan APK Exam Browser resmi SMK Negeri 1 Kandanghaur.',
    };
  }

  return verifyExamBrowserToken(options.token, options.nowSec, options.secret);
}
