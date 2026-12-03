import type { ProblemReason, ProblemReportTargetKind } from '@domain/report/problem-report';

/** Libellés des motifs (docs/moderation-domain.md, section 6). */
export const PROBLEM_REASON_LABELS: Record<ProblemReason, string> = {
  paying: 'Devenu payant',
  private_access: 'Accès privé ou réservé',
  not_exists: 'N’existe pas ou introuvable',
  wrong_info: 'Informations fausses (places, position)',
  dangerous: 'Dangereux',
  inappropriate: 'Propos ou image déplacés',
  personal_data: 'Données personnelles (plaque, visage, nom)',
  spam: 'Publicité ou hors sujet',
  other: 'Autre',
};

export const PROBLEM_QUESTION: Record<ProblemReportTargetKind, string> = {
  parking: 'Quel est le problème avec ce parking ?',
  comment: 'Quel est le problème avec ce commentaire ?',
  photo: 'Quel est le problème avec cette photo ?',
};
