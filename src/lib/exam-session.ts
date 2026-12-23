export const EXAM_SUBMISSION_GRACE_MS = 30_000;

export interface ExamAnswerQuestion {
  id: string;
  optionE?: string | null;
}

export function assertExamSessionCanSubmit<T extends { startedAt: Date }>(
  session: T | null | undefined,
  durationMinutes: number,
  nowMs: number = Date.now(),
): asserts session is T {
  if (!session) {
    throw new Error('Sesi ujian tidak ditemukan. Silakan mulai ujian terlebih dahulu.');
  }
  if (!Number.isInteger(durationMinutes) || durationMinutes <= 0) {
    throw new Error('Durasi ujian tidak valid.');
  }

  const startedAtMs = session.startedAt.getTime();
  if (!Number.isFinite(startedAtMs)) {
    throw new Error('Waktu mulai sesi ujian tidak valid.');
  }

  const deadlineMs = startedAtMs + durationMinutes * 60_000;
  if (nowMs > deadlineMs + EXAM_SUBMISSION_GRACE_MS) {
    throw new Error('Waktu ujian telah berakhir. Pengumpulan jawaban ditolak.');
  }
}

export function normalizeExamAnswers(
  answers: unknown,
  questions: readonly ExamAnswerQuestion[],
): Record<string, string> {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return {};

  const validQuestions = new Map(questions.map((question) => [question.id, question.optionE]));
  const normalized: Record<string, string> = {};

  for (const [questionId, rawAnswer] of Object.entries(answers)) {
    if (!validQuestions.has(questionId) || typeof rawAnswer !== 'string') continue;
    if (!/^[A-E]$/i.test(rawAnswer)) continue;

    const answer = rawAnswer.toUpperCase();
    if (answer === 'E' && !validQuestions.get(questionId)) continue;
    normalized[questionId] = answer;
  }

  return normalized;
}

export function areExamAnswersEqual(
  left: Record<string, string>,
  right: Record<string, string>,
): boolean {
  const leftKeys = Object.keys(left);
  if (leftKeys.length !== Object.keys(right).length) return false;
  return leftKeys.every((key) => left[key] === right[key]);
}
