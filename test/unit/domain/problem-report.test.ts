import { describe, expect, it } from 'vitest';
import {
  InvalidProblemReportError,
  PROBLEM_DETAILS_MAX_LENGTH,
  ProblemReport,
  type ProblemReportTarget,
} from '@domain/report/problem-report';

const parking: ProblemReportTarget = { kind: 'parking', parkingId: 'p1' };
const comment: ProblemReportTarget = { kind: 'comment', parkingId: 'p1', commentId: 'c1' };
const photo: ProblemReportTarget = { kind: 'photo', parkingId: 'p1', photoId: 'ph1' };

const reasonOf = (result: ReturnType<typeof ProblemReport.create>) =>
  !result.ok && result.error instanceof InvalidProblemReportError ? result.error.reason : null;

describe('ProblemReport', () => {
  it('propose les motifs d’un parking, puis ceux d’un commentaire ou d’une photo', () => {
    expect(ProblemReport.reasonsFor('parking')).toEqual([
      'paying',
      'private_access',
      'not_exists',
      'wrong_info',
      'dangerous',
      'other',
    ]);
    expect(ProblemReport.reasonsFor('comment')).toEqual([
      'inappropriate',
      'personal_data',
      'spam',
      'other',
    ]);
    expect(ProblemReport.reasonsFor('photo')).toEqual(ProblemReport.reasonsFor('comment'));
  });

  it('accepte un motif adapté à la cible, sans précision', () => {
    const result = ProblemReport.create({ target: parking, reason: 'paying' });

    expect(result.ok && result.value).toMatchObject({ reason: 'paying', details: null });
  });

  it.each([
    [parking, 'spam'],
    [comment, 'paying'],
    [photo, 'dangerous'],
  ] as const)('refuse un motif qui ne correspond pas à la cible (%o, %s)', (target, reason) => {
    expect(reasonOf(ProblemReport.create({ target, reason }))).toBe('reason-not-allowed');
  });

  it('exige une précision pour « autre », espaces seuls compris', () => {
    expect(reasonOf(ProblemReport.create({ target: comment, reason: 'other' }))).toBe(
      'details-required',
    );
    expect(
      reasonOf(ProblemReport.create({ target: comment, reason: 'other', details: '   ' })),
    ).toBe('details-required');
  });

  it('retire les espaces autour de la précision, et la laisse vide si rien n’est écrit', () => {
    const written = ProblemReport.create({
      target: photo,
      reason: 'other',
      details: '  Mon visage  ',
    });
    const blank = ProblemReport.create({ target: photo, reason: 'spam', details: '   ' });

    expect(written.ok && written.value.details).toBe('Mon visage');
    expect(blank.ok && blank.value.details).toBeNull();
  });

  it(`accepte ${PROBLEM_DETAILS_MAX_LENGTH} caractères, pas un de plus`, () => {
    const max = 'a'.repeat(PROBLEM_DETAILS_MAX_LENGTH);

    expect(ProblemReport.create({ target: parking, reason: 'wrong_info', details: max }).ok).toBe(
      true,
    );
    expect(
      reasonOf(ProblemReport.create({ target: parking, reason: 'wrong_info', details: `${max}a` })),
    ).toBe('details-too-long');
  });
});
