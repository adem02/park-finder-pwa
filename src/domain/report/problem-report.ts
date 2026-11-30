import type { ParkingId } from '../parking/parking-summary';
import { DomainError } from '../shared/domain-error';
import { err, ok, type Result } from '../shared/result';

/**
 * « Signaler un problème » à la modération (docs/moderation-domain.md, section 6) : un parking, un
 * commentaire ou une photo, avec un motif. Distinct du signalement de places libres (availability).
 */
export type ProblemReportTarget =
  | { readonly kind: 'parking'; readonly parkingId: ParkingId }
  | { readonly kind: 'comment'; readonly parkingId: ParkingId; readonly commentId: string }
  | { readonly kind: 'photo'; readonly parkingId: ParkingId; readonly photoId: string };

export type ProblemReportTargetKind = ProblemReportTarget['kind'];

/** Motifs acceptés par l'API pour un parking (codes de l'API, libellés dans l'interface). */
export const PARKING_PROBLEM_REASONS = [
  'paying',
  'private_access',
  'not_exists',
  'wrong_info',
  'dangerous',
  'other',
] as const;

/** Motifs acceptés pour un commentaire ou une photo. */
export const CONTENT_ITEM_PROBLEM_REASONS = [
  'inappropriate',
  'personal_data',
  'spam',
  'other',
] as const;

export type ParkingProblemReason = (typeof PARKING_PROBLEM_REASONS)[number];
export type ContentItemProblemReason = (typeof CONTENT_ITEM_PROBLEM_REASONS)[number];
export type ProblemReason = ParkingProblemReason | ContentItemProblemReason;

/** Précision libre : 300 caractères au plus, obligatoire pour « autre ». */
export const PROBLEM_DETAILS_MAX_LENGTH = 300;

export class InvalidProblemReportError extends DomainError {
  readonly kind = 'InvalidProblemReport';

  constructor(readonly reason: 'reason-not-allowed' | 'details-required' | 'details-too-long') {
    super(
      reason === 'reason-not-allowed'
        ? 'Ce motif ne correspond pas à ce contenu.'
        : reason === 'details-required'
          ? 'Une précision est nécessaire pour « autre ».'
          : `La précision dépasse ${PROBLEM_DETAILS_MAX_LENGTH} caractères.`,
    );
  }
}

export class ProblemReport {
  private constructor(
    readonly target: ProblemReportTarget,
    readonly reason: ProblemReason,
    /** Absente si rien n'a été écrit (espaces retirés). */
    readonly details: string | null,
  ) {}

  /** Les motifs proposés pour un type de cible, dans l'ordre d'affichage. */
  static reasonsFor(kind: ProblemReportTargetKind): readonly ProblemReason[] {
    return kind === 'parking' ? PARKING_PROBLEM_REASONS : CONTENT_ITEM_PROBLEM_REASONS;
  }

  static create(input: {
    target: ProblemReportTarget;
    reason: ProblemReason;
    details?: string;
  }): Result<ProblemReport, InvalidProblemReportError> {
    if (!ProblemReport.reasonsFor(input.target.kind).includes(input.reason)) {
      return err(new InvalidProblemReportError('reason-not-allowed'));
    }

    const details = input.details?.trim() ?? '';
    if (details.length > PROBLEM_DETAILS_MAX_LENGTH) {
      return err(new InvalidProblemReportError('details-too-long'));
    }
    if (input.reason === 'other' && details.length === 0) {
      return err(new InvalidProblemReportError('details-required'));
    }

    return ok(new ProblemReport(input.target, input.reason, details.length > 0 ? details : null));
  }
}
