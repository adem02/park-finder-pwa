import type { Capability } from '@domain/moderation/moderation';

/** Le nom d'une capacité d'admin, en clair (onglet Équipe, Profil, journal). */
export const CAPABILITY_LABELS: Record<Capability, string> = {
  'moderators.manage': 'Gérer les modérateurs',
  'sanctions.long': 'Sanctions longues',
};

/** Ce que la capacité permet, une ligne sous la case. */
export const CAPABILITY_HINTS: Record<Capability, string> = {
  'moderators.manage': 'Voir l’équipe, nommer et retirer des modérateurs.',
  'sanctions.long': 'Couper la parole plus de 7 jours, ou sans fin.',
};

export const isCapability = (value: string): value is Capability =>
  value in CAPABILITY_LABELS;
