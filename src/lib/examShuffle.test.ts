import { describe, expect, it } from 'vitest';
import { shuffleExamForStudent, type RawExamQuestion } from './examShuffle';

const sampleQuestions: RawExamQuestion[] = Array.from({ length: 12 }, (_, idx) => ({
  id: `q-${idx + 1}`,
  questionNumber: idx + 1,
  questionText: `Pertanyaan ke-${idx + 1}`,
  imageUrl: null,
  optionA: `Opsi A ${idx + 1}`,
  optionB: `Opsi B ${idx + 1}`,
  optionC: `Opsi C ${idx + 1}`,
  optionD: `Opsi D ${idx + 1}`,
  optionE: idx % 2 === 0 ? `Opsi E ${idx + 1}` : null,
}));

describe('shuffleExamForStudent', () => {
  it('produces identical question and option order for the same student and exam', () => {
    const first = shuffleExamForStudent(sampleQuestions, 'exam-1', 'student-a');
    const second = shuffleExamForStudent(sampleQuestions, 'exam-1', 'student-a');

    expect(first).toEqual(second);
    expect(first.map((q) => q.questionNumber)).toEqual(sampleQuestions.map((_, i) => i + 1));
  });

  it('produces different orders for different students while preserving original keys', () => {
    const studentA = shuffleExamForStudent(sampleQuestions, 'exam-1', 'student-a');
    const studentB = shuffleExamForStudent(sampleQuestions, 'exam-1', 'student-b');

    expect(studentA.map((q) => q.id)).not.toEqual(studentB.map((q) => q.id));

    for (const q of studentA) {
      const original = sampleQuestions.find((item) => item.id === q.id)!;
      const expectedCount = original.optionE ? 5 : 4;
      expect(q.options).toHaveLength(expectedCount);
      expect(new Set(q.options.map((o) => o.originalKey)).size).toBe(expectedCount);
      for (const opt of q.options) {
        const expectedText = original[`option${opt.originalKey}` as keyof RawExamQuestion];
        expect(opt.text).toBe(expectedText);
      }
    }
  });
});
