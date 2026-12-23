import { NextResponse } from 'next/server';
import { AUTH_SESSION_MAX_AGE_SECONDS, createAuthToken } from '@/lib/auth-token';
import {
  EXAMBRO_COOKIE_NAME,
  EXAMBRO_MAX_TOKEN_AGE_SECONDS,
  EXAMBRO_USER_AGENT_MARKER,
  createExamBrowserToken,
  isExambroSecretConfigured,
} from '@/lib/exambro';
import { hashExamLaunchTicket } from '@/lib/exambro-launch';
import { prisma } from '@/lib/prisma';

export async function POST(request: Request) {
  if (!isExambroSecretConfigured()) {
    return Response.json({ error: 'Konfigurasi keamanan Exam Browser belum tersedia.' }, { status: 503 });
  }

  const userAgent = request.headers.get('user-agent') ?? '';
  if (!userAgent.includes(EXAMBRO_USER_AGENT_MARKER)) {
    return Response.json({ error: 'Permintaan harus berasal dari aplikasi Nesaka Exambro.' }, { status: 403 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json({ error: 'Tiket peluncuran tidak valid.' }, { status: 400 });
  }

  const ticket = formData.get('ticket');
  if (typeof ticket !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(ticket)) {
    return Response.json({ error: 'Tiket peluncuran tidak valid.' }, { status: 400 });
  }

  const now = new Date();
  const tokenHash = hashExamLaunchTicket(ticket);
  const redeemed = await prisma.$transaction(async (transaction) => {
    const storedTicket = await transaction.examLaunchTicket.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, examId: true, expiresAt: true, consumedAt: true },
    });

    if (!storedTicket || storedTicket.consumedAt || storedTicket.expiresAt <= now) return null;

    const consumed = await transaction.examLaunchTicket.updateMany({
      where: {
        id: storedTicket.id,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: { consumedAt: now },
    });
    if (consumed.count !== 1) return null;

    const [student, exam] = await Promise.all([
      transaction.user.findFirst({
        where: { id: storedTicket.userId, role: 'STUDENT' },
        select: { id: true },
      }),
      transaction.exam.findFirst({
        where: {
          id: storedTicket.examId,
          isPublished: true,
          requireExamBrowser: true,
          course: { enrollments: { some: { studentId: storedTicket.userId } } },
          results: { none: { studentId: storedTicket.userId } },
        },
        select: { id: true },
      }),
    ]);

    if (!student || !exam) return null;
    return { userId: student.id, examId: exam.id };
  });

  if (!redeemed) {
    return Response.json({ error: 'Tiket kedaluwarsa, sudah digunakan, atau tidak lagi berlaku.' }, { status: 401 });
  }

  const nowSeconds = Math.floor(now.getTime() / 1000);
  const response = NextResponse.redirect(
    new URL(`/dashboard/exams/${encodeURIComponent(redeemed.examId)}`, request.url),
    { status: 303 },
  );
  const secure = new URL(request.url).protocol === 'https:';

  response.cookies.set('auth_token', createAuthToken(redeemed.userId, nowSeconds), {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: AUTH_SESSION_MAX_AGE_SECONDS,
  });
  response.cookies.set(
    EXAMBRO_COOKIE_NAME,
    createExamBrowserToken('1.0', 'sec', nowSeconds),
    {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/',
      maxAge: EXAMBRO_MAX_TOKEN_AGE_SECONDS,
    },
  );
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
