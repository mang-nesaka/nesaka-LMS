"use server";

import { prisma } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { cookies, headers } from 'next/headers';
import { requireRole } from '@/lib/auth';
import {
  EXAMBRO_COOKIE_NAME,
  EXAMBRO_HEADER_NAME,
  verifyExamBrowserRequest,
} from '@/lib/exambro';
import { assertExamSessionCanSubmit, normalizeExamAnswers } from '@/lib/exam-session';
import ExcelJS from 'exceljs';

export async function assertExamBrowserAccess(requireExamBrowser: boolean) {
  if (!requireExamBrowser) return;

  const [headerStore, cookieStore] = await Promise.all([headers(), cookies()]);
  const userAgent = headerStore.get('user-agent');
  const token = headerStore.get(EXAMBRO_HEADER_NAME) ?? cookieStore.get(EXAMBRO_COOKIE_NAME)?.value ?? null;
  const verification = verifyExamBrowserRequest({ userAgent, token });
  if (!verification.valid) {
    throw new Error(verification.reason || 'Ujian ini wajib dibuka menggunakan APK Exam Browser Nesaka.');
  }
}


export async function createExamFromExcel(formData: FormData) {
  const currentUser = await requireRole('TEACHER', 'ADMIN');

  const title = (formData.get('title') as string)?.trim();
  const courseId = (formData.get('courseId') as string)?.trim();
  const requestedDuration = Number.parseInt(formData.get('durationMinutes') as string, 10);
  const durationMinutes = Number.isInteger(requestedDuration) && requestedDuration >= 5 && requestedDuration <= 360
    ? requestedDuration
    : 60;
  const description = (formData.get('description') as string)?.trim();
  const hasRequireFlag = formData.get('requireExamBrowserPresent') === '1';
  const requireExamBrowser = hasRequireFlag
    ? formData.get('requireExamBrowser') === 'on' || formData.get('requireExamBrowser') === 'true'
    : formData.get('requireExamBrowser') !== 'false';
  const file = formData.get('file') as File;

  if (!title || !courseId) {
    throw new Error('Judul ujian dan kelas wajib dipilih.');
  }

  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: { teacherId: true },
  });
  if (!course) throw new Error('Kelas tidak ditemukan.');
  if (currentUser.role !== 'ADMIN' && course.teacherId !== currentUser.id) {
    throw new Error('Anda hanya dapat membuat ujian di kelas yang Anda kelola.');
  }

  if (!file || file.name === 'undefined') {
    throw new Error('File Excel soal ujian (.xlsx) wajib diunggah.');
  }
  if (file.size === 0 || file.size > 5 * 1024 * 1024) {
    throw new Error('Ukuran file Excel harus lebih dari 0 dan maksimal 5MB.');
  }

  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);

  const workbook = new ExcelJS.Workbook();
  const excelBuffer = buffer as unknown as Parameters<typeof workbook.xlsx.load>[0];
  await workbook.xlsx.load(excelBuffer);
  const worksheet = workbook.worksheets[0];

  if (!worksheet) {
    throw new Error('Sheet pada file Excel tidak ditemukan.');
  }
  if (worksheet.rowCount > 501) {
    throw new Error('File Excel maksimal berisi 500 baris soal.');
  }

  const questionsToCreate: Array<{
    questionNumber: number;
    questionText: string;
    imageUrl: string | null;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    optionE: string | null;
    correctAnswer: string;
  }> = [];

  // Baris 1 adalah header, mulai baca dari baris 2
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber > 1) {
      const getVal = (col: number) => {
        const val = row.getCell(col).value;
        if (val === null || val === undefined) return '';
        if (typeof val === 'object') {
          const textValue = val as { richText?: unknown; text?: unknown };
          // Jika cell berisi rich text ExcelJS
          if (Array.isArray(textValue.richText)) {
            return textValue.richText
              .map((part: { text?: string }) => part.text || '')
              .join('')
              .trim();
          }
          if (textValue.text !== undefined) return String(textValue.text).trim();
        }
        return String(val).trim();
      };

      const qText = getVal(2); // Kolom B: Pertanyaan
      const imgUrl = getVal(3); // Kolom C: URL Gambar
      const optA = getVal(4);  // Kolom D: Opsi A
      const optB = getVal(5);  // Kolom E: Opsi B
      const optC = getVal(6);  // Kolom F: Opsi C
      const optD = getVal(7);  // Kolom G: Opsi D
      const optE = getVal(8);  // Kolom H: Opsi E
      const rawKey = getVal(9).toUpperCase(); // Kolom I: Kunci Jawaban

      // Validasi kunci
      if (qText && optA && optB && !['A', 'B', 'C', 'D', 'E'].includes(rawKey)) {
        throw new Error(`Kunci jawaban pada baris ${rowNumber} harus A, B, C, D, atau E.`);
      }
      const validKey = rawKey;

      if (qText && optA && optB) {
        questionsToCreate.push({
          questionNumber: questionsToCreate.length + 1,
          questionText: qText,
          imageUrl: imgUrl || null,
          optionA: optA,
          optionB: optB,
          optionC: optC || '-',
          optionD: optD || '-',
          optionE: optE || null,
          correctAnswer: validKey,
        });
      }
    }
  });

  if (questionsToCreate.length === 0) {
    throw new Error('Tidak ada data soal valid yang ditemukan di file Excel. Pastikan mengisi kolom pertanyaan, pilihan A, dan B.');
  }

  // Buat Ujian beserta seluruh soalnya
  const exam = await prisma.exam.create({
    data: {
      courseId,
      title,
      description: description || `Ujian CBT ${questionsToCreate.length} butir soal`,
      durationMinutes,
      isPublished: false,
      requireExamBrowser,
      questions: {
        create: questionsToCreate,
      },
    },
  });

  revalidatePath('/dashboard/exams');
  return { success: true, examId: exam.id, count: questionsToCreate.length };
}

export async function publishExam(formData: FormData) {
  await requireRole('ADMIN', 'TU', 'WAKA_KURIKULUM');

  const examId = formData.get('id');
  if (typeof examId !== 'string' || !examId) throw new Error('ID ujian tidak valid.');

  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    select: { id: true, isPublished: true },
  });
  if (!exam) throw new Error('Ujian tidak ditemukan.');
  if (exam.isPublished) throw new Error('Ujian ini sudah dipublikasikan.');

  await prisma.exam.update({
    where: { id: examId },
    data: { isPublished: true },
  });

  revalidatePath('/dashboard/exams');
  revalidatePath('/dashboard');
}

export async function deleteExam(formData: FormData) {
  const currentUser = await requireRole('TEACHER', 'ADMIN');
  const examId = formData.get('id') as string;
  if (!examId) throw new Error('ID ujian tidak valid.');

  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    select: { isPublished: true, course: { select: { teacherId: true } } },
  });
  if (!exam) throw new Error('Ujian tidak ditemukan.');
  if (currentUser.role !== 'ADMIN' && exam.course.teacherId !== currentUser.id) {
    throw new Error('Anda hanya dapat menghapus ujian di kelas yang Anda kelola.');
  }
  if (currentUser.role === 'TEACHER' && exam.isPublished) {
    throw new Error('Ujian yang sudah dipublikasikan tidak dapat dihapus oleh guru.');
  }

  await prisma.exam.delete({
    where: { id: examId },
  });

  revalidatePath('/dashboard/exams');
}

export async function toggleExamBrowserRequirement(formData: FormData) {
  const currentUser = await requireRole('ADMIN', 'TU', 'WAKA_KURIKULUM', 'TEACHER');

  const examId = formData.get('id');
  if (typeof examId !== 'string' || !examId) throw new Error('ID ujian tidak valid.');

  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    select: { id: true, isPublished: true, requireExamBrowser: true, course: { select: { teacherId: true } } },
  });
  if (!exam) throw new Error('Ujian tidak ditemukan.');
  if (currentUser.role === 'TEACHER') {
    if (exam.course.teacherId !== currentUser.id) {
      throw new Error('Anda hanya dapat mengubah pengaturan ujian di kelas Anda.');
    }
    if (exam.isPublished) {
      throw new Error('Pengaturan ujian yang sudah dipublikasikan hanya dapat diubah oleh Admin/TU/Waka Kurikulum.');
    }
  }

  await prisma.exam.update({
    where: { id: examId },
    data: { requireExamBrowser: !exam.requireExamBrowser },
  });

  revalidatePath('/dashboard/exams');
  revalidatePath(`/dashboard/exams/${examId}`);
}

export async function startExamSessionAction(examId: string) {
  const { id: userId } = await requireRole('STUDENT');
  if (!examId) throw new Error('ID ujian tidak valid.');

  const existingResult = await prisma.examResult.findUnique({
    where: { examId_studentId: { examId, studentId: userId } },
    select: { id: true },
  });
  if (existingResult) throw new Error('Ujian ini sudah pernah dikumpulkan.');

  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    select: {
      isPublished: true,
      durationMinutes: true,
      requireExamBrowser: true,
      questions: {
        select: { id: true, optionE: true },
      },
      course: {
        select: {
          enrollments: {
            where: { studentId: userId },
            select: { id: true },
            take: 1,
          },
        },
      },
    },
  });
  if (!exam?.isPublished) throw new Error('Ujian ini belum dipublikasikan.');
  if (!exam.course.enrollments.length) throw new Error('Anda tidak terdaftar pada kelas ujian ini.');

  await assertExamBrowserAccess(exam.requireExamBrowser);

  const session = await prisma.examSession.upsert({
    where: { examId_studentId: { examId, studentId: userId } },
    update: {},
    create: {
      examId,
      studentId: userId,
    },
    select: {
      startedAt: true,
      answers: true,
      violationsCount: true,
    },
  });

  const nowMs = Date.now();
  assertExamSessionCanSubmit(session, exam.durationMinutes, nowMs);
  const deadlineMs = session.startedAt.getTime() + exam.durationMinutes * 60 * 1000;
  const remainingSeconds = Math.max(0, Math.ceil((deadlineMs - nowMs) / 1000));

  return {
    startedAt: session.startedAt.toISOString(),
    remainingSeconds,
    violationsCount: session.violationsCount,
    savedAnswers: normalizeExamAnswers(session.answers, exam.questions),
  };
}

export async function saveExamAnswersAction(examId: string, answers: Record<string, string>) {
  const { id: userId } = await requireRole('STUDENT');
  const requestReceivedAt = Date.now();
  if (!examId) throw new Error('ID ujian tidak valid.');
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
    throw new Error('Jawaban ujian tidak valid.');
  }

  const existingResult = await prisma.examResult.findUnique({
    where: { examId_studentId: { examId, studentId: userId } },
    select: { id: true },
  });
  if (existingResult) throw new Error('Ujian ini sudah pernah dikumpulkan.');

  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    select: {
      isPublished: true,
      durationMinutes: true,
      requireExamBrowser: true,
      questions: { select: { id: true, optionE: true } },
      course: {
        select: {
          enrollments: {
            where: { studentId: userId },
            select: { id: true },
            take: 1,
          },
        },
      },
    },
  });
  if (!exam?.isPublished) throw new Error('Ujian ini belum dipublikasikan.');
  if (!exam.course.enrollments.length) {
    throw new Error('Anda tidak terdaftar pada kelas ujian ini.');
  }

  await assertExamBrowserAccess(exam.requireExamBrowser);

  const session = await prisma.examSession.findUnique({
    where: { examId_studentId: { examId, studentId: userId } },
    select: { id: true, startedAt: true },
  });
  assertExamSessionCanSubmit(session, exam.durationMinutes, requestReceivedAt);

  const updated = await prisma.examSession.updateMany({
    where: {
      id: session.id,
      examId,
      studentId: userId,
    },
    data: {
      answers: normalizeExamAnswers(answers, exam.questions),
    },
  });
  if (updated.count !== 1) {
    throw new Error('Sesi ujian sudah berakhir. Jawaban tidak dapat disimpan.');
  }

  return { success: true };
}

export async function recordExamViolationAction(
  examId: string,
  reason: string,
  source: 'WEB' | 'ANDROID' = 'WEB',
) {
  const { id: userId } = await requireRole('STUDENT');
  if (!examId) throw new Error('ID ujian tidak valid.');

  const existingResult = await prisma.examResult.findUnique({
    where: { examId_studentId: { examId, studentId: userId } },
    select: { id: true },
  });
  if (existingResult) {
    return { violationsCount: 0, alreadySubmitted: true };
  }

  const existingSession = await prisma.examSession.findUnique({
    where: { examId_studentId: { examId, studentId: userId } },
    select: { id: true, violationsCount: true, violationLogs: true },
  });
  if (!existingSession) {
    throw new Error('Sesi ujian tidak ditemukan. Silakan mulai ujian terlebih dahulu.');
  }

  const prevLogs: Prisma.InputJsonObject[] = Array.isArray(existingSession?.violationLogs)
    ? existingSession.violationLogs.flatMap((entry): Prisma.InputJsonObject[] => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return [];
        return [{
          reason: typeof entry.reason === 'string' ? entry.reason : '',
          source: typeof entry.source === 'string' ? entry.source : 'WEB',
          at: typeof entry.at === 'string' ? entry.at : '',
        }];
      })
    : [];
  const nextLogs: Prisma.InputJsonObject[] = [
    ...prevLogs.slice(-29),
    {
      reason: String(reason || 'Pelanggaran terdeteksi').slice(0, 200),
      source,
      at: new Date().toISOString(),
    },
  ];

  const updated = await prisma.examSession.update({
    where: { id: existingSession.id },
    data: {
      violationsCount: { increment: 1 },
      violationLogs: nextLogs,
    },
    select: { violationsCount: true },
  });

  return { violationsCount: updated.violationsCount, alreadySubmitted: false };
}

export async function submitExamAction(
  examId: string, 
  answers: Record<string, string>, 
  violationsCount: number = 0
) {
  const { id: userId } = await requireRole('STUDENT');
  const requestReceivedAt = Date.now();
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
    throw new Error('Jawaban ujian tidak valid.');
  }

  if (!Number.isInteger(violationsCount) || violationsCount < 0) {
    throw new Error('Jumlah pelanggaran tidak valid.');
  }

  const existingResult = await prisma.examResult.findUnique({
    where: { examId_studentId: { examId, studentId: userId } },
    select: { id: true },
  });
  if (existingResult) throw new Error('Ujian ini sudah pernah dikumpulkan.');

  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    select: {
      isPublished: true,
      durationMinutes: true,
      requireExamBrowser: true,
      course: {
        select: {
          enrollments: {
            where: { studentId: userId },
            select: { id: true },
            take: 1,
          },
        },
      },
    },
  });
  if (!exam?.isPublished) {
    throw new Error('Ujian ini belum dipublikasikan.');
  }
  if (!exam.course.enrollments.length) {
    throw new Error('Anda tidak terdaftar pada kelas ujian ini.');
  }

  await assertExamBrowserAccess(exam.requireExamBrowser);

  const session = await prisma.examSession.findUnique({
    where: { examId_studentId: { examId, studentId: userId } },
    select: { startedAt: true, answers: true, violationsCount: true, violationLogs: true },
  });
  assertExamSessionCanSubmit(session, exam.durationMinutes, requestReceivedAt);

  // Ambil data soal
  const questions = await prisma.question.findMany({
    where: { examId },
    select: { id: true, correctAnswer: true, optionE: true },
  });

  if (questions.length === 0) {
    throw new Error('Soal ujian tidak ditemukan.');
  }

  let correctCount = 0;
  const normalizedAnswers = {
    ...normalizeExamAnswers(session.answers, questions),
    ...normalizeExamAnswers(answers, questions),
  };
  questions.forEach((q) => {
    const studentAnswer = normalizedAnswers[q.id] ?? '';
    if (studentAnswer === q.correctAnswer.toUpperCase()) {
      correctCount++;
    }
  });

  const totalQuestions = questions.length;
  const score = Math.round((correctCount / totalQuestions) * 1000) / 10; // Nilai skala 100 dengan 1 desimal
  const finalViolationsCount = Math.max(violationsCount, session?.violationsCount ?? 0);
  const durationSeconds = Math.min(
    exam.durationMinutes * 60,
    Math.max(0, Math.round((requestReceivedAt - session.startedAt.getTime()) / 1000)),
  );

  const result = await prisma.$transaction(async (tx) => {
    const created = await tx.examResult.create({
      data: {
        examId,
        studentId: userId,
        score,
        totalCorrect: correctCount,
        totalQuestions,
        answers: normalizedAnswers,
        violationsCount: finalViolationsCount,
        durationSeconds,
        violationLogs: session?.violationLogs ?? undefined,
      },
    });
    if (session) {
      await tx.examSession.deleteMany({
        where: { examId, studentId: userId },
      });
    }
    return created;
  });

  revalidatePath('/dashboard/exams');
  return {
    success: true,
    score: result.score,
    totalCorrect: result.totalCorrect,
    totalQuestions: result.totalQuestions,
    violationsCount: result.violationsCount,
  };
}

export async function getExamResultReview(resultId: string) {
  const currentUser = await requireRole('TEACHER', 'ADMIN', 'KEPSEK', 'WAKA_KURIKULUM');
  const result = await prisma.examResult.findUnique({
    where: { id: resultId },
    include: {
      student: {
        select: { name: true, studentClass: true },
      },
      exam: {
        include: {
          course: { select: { title: true, teacherId: true } },
          questions: {
            orderBy: { questionNumber: 'asc' },
            select: {
              id: true,
              questionNumber: true,
              questionText: true,
              imageUrl: true,
              optionA: true,
              optionB: true,
              optionC: true,
              optionD: true,
              optionE: true,
              correctAnswer: true,
            },
          },
        },
      },
    },
  });

  if (!result) throw new Error('Hasil ujian tidak ditemukan.');
  if (currentUser.role === 'TEACHER' && result.exam.course.teacherId !== currentUser.id) {
    throw new Error('Anda tidak memiliki akses ke hasil ujian ini.');
  }

  const savedAnswers = result.answers && typeof result.answers === 'object' && !Array.isArray(result.answers)
    ? result.answers as Record<string, unknown>
    : {};

  return {
    studentName: result.student.name,
    studentClass: result.student.studentClass,
    examTitle: result.exam.title,
    courseTitle: result.exam.course.title,
    score: result.score,
    totalCorrect: result.totalCorrect,
    totalQuestions: result.totalQuestions,
    questions: result.exam.questions.map((question) => {
      const savedAnswer = savedAnswers[question.id];
      const selectedAnswer = typeof savedAnswer === 'string' ? savedAnswer : null;
      const options = [
        ['A', question.optionA],
        ['B', question.optionB],
        ['C', question.optionC],
        ['D', question.optionD],
        ...(question.optionE ? [['E', question.optionE] as const] : []),
      ];

      return {
        questionNumber: question.questionNumber,
        questionText: question.questionText,
        imageUrl: question.imageUrl,
        selectedAnswer,
        correctAnswer: question.correctAnswer,
        isCorrect: selectedAnswer?.toUpperCase() === question.correctAnswer.toUpperCase(),
        options,
      };
    }),
  };
}

export async function uploadExamGradeTemplate(formData: FormData) {
  const currentUser = await requireRole('TEACHER', 'ADMIN');
  const examId = formData.get('examId');
  const file = formData.get('file');

  if (typeof examId !== 'string' || !examId) throw new Error('Ujian tidak valid.');
  if (!(file instanceof File) || !file.name.toLowerCase().endsWith('.xlsx')) {
    throw new Error('Unggah file template Excel (.xlsx).');
  }
  if (file.size === 0 || file.size > 5 * 1024 * 1024) {
    throw new Error('Ukuran file harus lebih dari 0 dan maksimal 5MB.');
  }

  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    select: { course: { select: { teacherId: true } } },
  });
  if (!exam) throw new Error('Ujian tidak ditemukan.');
  if (currentUser.role === 'TEACHER' && exam.course.teacherId !== currentUser.id) {
    throw new Error('Anda hanya dapat mengolah nilai ujian yang Anda kelola.');
  }

  const workbook = new ExcelJS.Workbook();
  const buffer = Buffer.from(await file.arrayBuffer());
  await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  const worksheet = workbook.worksheets[0];
  if (!worksheet) throw new Error('Sheet template nilai tidak ditemukan.');

  const expectedHeaders = ['ID Hasil (Jangan Diubah)', 'Nama Siswa', 'Kelas', 'NIS/NISN', 'Nilai Saat Ini', 'Nilai Baru'];
  const actualHeaders = expectedHeaders.map((_, index) => String(worksheet.getCell(1, index + 1).value ?? '').trim());
  if (expectedHeaders.some((header, index) => actualHeaders[index] !== header)) {
    throw new Error('Format template tidak sesuai. Unduh template terbaru sebelum mengunggah.');
  }

  const updates: Array<{ id: string; score: number }> = [];
  const seenIds = new Set<string>();
  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
    const row = worksheet.getRow(rowNumber);
    const resultId = row.getCell(1).text.trim();
    const rawScore = row.getCell(6).value;
    if (!resultId && (rawScore === null || rawScore === undefined || rawScore === '')) continue;
    if (!resultId) throw new Error(`ID hasil wajib diisi pada baris ${rowNumber}.`);
    if (seenIds.has(resultId)) throw new Error(`ID hasil duplikat pada baris ${rowNumber}.`);
    seenIds.add(resultId);

    const score = typeof rawScore === 'number'
      ? rawScore
      : typeof rawScore === 'string'
        ? Number(rawScore.trim().replace(',', '.'))
        : Number.NaN;
    if (!Number.isFinite(score) || score < 0 || score > 100 || Math.abs(score * 10 - Math.round(score * 10)) > 1e-8) {
      throw new Error(`Nilai pada baris ${rowNumber} harus angka 0–100 dengan maksimal 1 angka desimal.`);
    }
    updates.push({ id: resultId, score });
  }

  if (updates.length === 0) throw new Error('Tidak ada nilai untuk diperbarui.');

  const matchingResults = await prisma.examResult.findMany({
    where: { id: { in: updates.map((update) => update.id) } },
    select: { id: true, examId: true },
  });
  if (matchingResults.length !== updates.length || matchingResults.some((result) => result.examId !== examId)) {
    throw new Error('Template berisi hasil ujian yang tidak sesuai dengan ujian terpilih.');
  }

  await prisma.$transaction(
    updates.map(({ id, score }) => prisma.examResult.update({ where: { id }, data: { score } }))
  );

  revalidatePath('/dashboard/exams/recap');
  revalidatePath('/dashboard/walikelas');
  return { updatedCount: updates.length };
}
