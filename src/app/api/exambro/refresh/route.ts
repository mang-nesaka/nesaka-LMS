import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/auth';
import {
  EXAMBRO_COOKIE_NAME,
  EXAMBRO_MAX_TOKEN_AGE_SECONDS,
  EXAMBRO_USER_AGENT_MARKER,
  createExamBrowserToken,
  isExambroSecretConfigured,
} from '@/lib/exambro';
import { prisma } from '@/lib/prisma';

export async function POST(request: Request) {
  if (!isExambroSecretConfigured()) {
    return Response.json({ error: 'Konfigurasi keamanan Exam Browser belum tersedia.' }, { status: 503 });
  }

  const userId = await getSessionUserId();
  if (!userId) return Response.json({ error: 'Sesi login tidak valid.' }, { status: 401 });

  const userAgent = request.headers.get('user-agent') ?? '';
  if (!userAgent.includes(EXAMBRO_USER_AGENT_MARKER)) {
    return Response.json({ error: 'Sesi harus diperbarui dari Nesaka Exambro.' }, { status: 403 });
  }

  let body: { examId?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'ID ujian tidak valid.' }, { status: 400 });
  }
  if (typeof body.examId !== 'string' || !body.examId || body.examId.length > 100) {
    return Response.json({ error: 'ID ujian tidak valid.' }, { status: 400 });
  }

  const allowed = await prisma.exam.findFirst({
    where: {
      id: body.examId,
      isPublished: true,
      requireExamBrowser: true,
      sessions: { some: { studentId: userId } },
      course: { enrollments: { some: { studentId: userId } } },
      results: { none: { studentId: userId } },
    },
    select: { id: true },
  });
  if (!allowed) return Response.json({ error: 'Sesi ujian tidak dapat diperbarui.' }, { status: 403 });

  const nowSeconds = Math.floor(Date.now() / 1000);
  const response = NextResponse.json({ success: true });
  response.cookies.set(EXAMBRO_COOKIE_NAME, createExamBrowserToken('1.0', 'sec', nowSeconds), {
    httpOnly: true,
    secure: new URL(request.url).protocol === 'https:',
    sameSite: 'lax',
    path: '/',
    maxAge: EXAMBRO_MAX_TOKEN_AGE_SECONDS,
  });
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
