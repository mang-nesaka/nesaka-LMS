import { describe, expect, it } from 'vitest';
import {
  areExamAnswersEqual,
  assertExamSessionCanSubmit,
  EXAM_SUBMISSION_GRACE_MS,
  normalizeExamAnswers,
} from './exam-session';

describe('exam session submission policy', () => {
  const startedAt = new Date('2026-12-23T00:00:00.000Z');

  it('requires a session before accepting a submission', () => {
    expect(() => assertExamSessionCanSubmit(null, 60, startedAt.getTime())).toThrow(
      'Sesi ujian tidak ditemukan',
    );
  });

  it('rejects submissions after the duration and grace period', () => {
    const threeHoursLater = startedAt.getTime() + 3 * 60 * 60 * 1000;
    expect(() => assertExamSessionCanSubmit({ startedAt }, 60, threeHoursLater)).toThrow(
      'Waktu ujian telah berakhir',
    );
  });

  it('allows a submission through the short network grace period', () => {
    const graceDeadline = startedAt.getTime() + 60 * 60 * 1000 + EXAM_SUBMISSION_GRACE_MS;
    expect(() => assertExamSessionCanSubmit({ startedAt }, 60, graceDeadline)).not.toThrow();
    expect(() => assertExamSessionCanSubmit({ startedAt }, 60, graceDeadline + 1)).toThrow(
      'Waktu ujian telah berakhir',
    );
  });

  it('normalizes autosaved answers to valid questions and options', () => {
    expect(normalizeExamAnswers(
      { q1: 'a', q2: 'E', unknown: 'B', q3: 'invalid' },
      [{ id: 'q1' }, { id: 'q2', optionE: null }, { id: 'q3', optionE: 'Option E' }],
    )).toEqual({ q1: 'A' });
  });

  it('compares answer snapshots without relying on key order', () => {
    expect(areExamAnswersEqual({ q1: 'A', q2: 'C' }, { q2: 'C', q1: 'A' })).toBe(true);
    expect(areExamAnswersEqual({ q1: 'A' }, { q1: 'B' })).toBe(false);
  });
});
