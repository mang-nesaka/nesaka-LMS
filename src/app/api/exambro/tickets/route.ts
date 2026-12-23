import { getSessionUserId } from '@/lib/auth';
import { isExambroSecretConfigured } from '@/lib/exambro';
import { createExamLaunchTicket } from '@/lib/exambro-launch';
import { prisma } from '@/lib/prisma';

export async function POST(request: Request) {
  if (!isExambroSecretConfigured()) {
    return Response.json({ error: 'Konfigurasi keamanan Exam Browser belum tersedia.' }, { status: 503 });
  }

  const userId = await getSessionUserId();
  if (!userId) return Response.json({ error: 'Sesi login tidak valid.' }, { status: 401 });

  const origin = request.headers.get('origin');
  try {
    if (!origin || new URL(origin).origin !== new URL(request.url).origin) {
      return Response.json({ error: 'Permintaan peluncuran tidak valid.' }, { status: 403 });
    }
  } catch {
    return Response.json({ error: 'Permintaan peluncuran tidak valid.' }, { status: 403 });
  }

  let body: { examId?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Data ujian tidak valid.' }, { status: 400 });
  }

  if (typeof body.examId !== 'string' || !body.examId || body.examId.length > 100) {
    return Response.json({ error: 'ID ujian tidak valid.' }, { status: 400 });
  }

  const student = await prisma.user.findFirst({
    where: { id: userId, role: 'STUDENT' },
    select: { id: true },
  });
  if (!student) return Response.json({ error: 'Hanya siswa yang dapat memulai ujian.' }, { status: 403 });

  const exam = await prisma.exam.findFirst({
    where: {
      id: body.examId,
      isPublished: true,
      requireExamBrowser: true,
      course: { enrollments: { some: { studentId: userId } } },
      results: { none: { studentId: userId } },
    },
    select: { id: true },
  });
  if (!exam) {
    return Response.json({ error: 'Ujian tidak tersedia untuk akun siswa ini.' }, { status: 403 });
  }

  const now = new Date();
  const ticket = createExamLaunchTicket(now);

  await prisma.$transaction([
    prisma.examLaunchTicket.deleteMany({ where: { expiresAt: { lte: now } } }),
    prisma.examLaunchTicket.deleteMany({
      where: { userId, examId: exam.id, consumedAt: null },
    }),
    prisma.examLaunchTicket.create({
      data: {
        tokenHash: ticket.tokenHash,
        userId,
        examId: exam.id,
        expiresAt: ticket.expiresAt,
      },
      select: { id: true },
    }),
  ]);

  return Response.json(
    { ticket: ticket.token },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
