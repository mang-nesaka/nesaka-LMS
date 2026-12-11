import { createHash } from 'node:crypto';

export interface RawExamQuestion {
  id: string;
  questionNumber: number;
  questionText: string;
  imageUrl: string | null;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  optionE: string | null;
}

export interface ShuffledExamOption {
  displayLabel: 'A' | 'B' | 'C' | 'D' | 'E';
  originalKey: 'A' | 'B' | 'C' | 'D' | 'E';
  text: string;
}

export interface ShuffledExamQuestion {
  id: string;
  questionNumber: number;
  originalQuestionNumber: number;
  questionText: string;
  imageUrl: string | null;
  options: ShuffledExamOption[];
}

const OPTION_LABELS: Array<'A' | 'B' | 'C' | 'D' | 'E'> = ['A', 'B', 'C', 'D', 'E'];

function createSeededRandom(seedInput: string): () => number {
  const digest = createHash('sha256').update(seedInput).digest();
  let state = digest.readUInt32LE(0) ^ digest.readUInt32LE(4) ^ digest.readUInt32LE(8) ^ digest.readUInt32LE(12);
  if (state === 0) state = 0x6d2b79f5;

  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicShuffle<T>(items: readonly T[], seedInput: string): T[] {
  const copy = [...items];
  const rand = createSeededRandom(seedInput);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function shuffleExamForStudent(
  questions: readonly RawExamQuestion[],
  examId: string,
  studentId: string,
): ShuffledExamQuestion[] {
  const shuffledQuestions = deterministicShuffle(questions, `${examId}:${studentId}:questions`);

  return shuffledQuestions.map((question, index) => {
    const rawOptions: Array<{ originalKey: 'A' | 'B' | 'C' | 'D' | 'E'; text: string }> = [
      { originalKey: 'A', text: question.optionA },
      { originalKey: 'B', text: question.optionB },
      { originalKey: 'C', text: question.optionC },
      { originalKey: 'D', text: question.optionD },
      ...(question.optionE ? [{ originalKey: 'E' as const, text: question.optionE }] : []),
    ];

    const shuffledOptions = deterministicShuffle(
      rawOptions,
      `${examId}:${studentId}:q:${question.id}`,
    ).map((opt, optIdx) => ({
      displayLabel: OPTION_LABELS[optIdx],
      originalKey: opt.originalKey,
      text: opt.text,
    }));

    return {
      id: question.id,
      questionNumber: index + 1,
      originalQuestionNumber: question.questionNumber,
      questionText: question.questionText,
      imageUrl: question.imageUrl,
      options: shuffledOptions,
    };
  });
}
