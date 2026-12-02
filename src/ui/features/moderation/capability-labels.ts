import type { Capability } from '@domain/moderation/moderation';

/** Le nom d'une capacité d'admin, en clair (onglet Équipe, Profil, journal). */
export const CAPABILITY_LABELS: Record<Capability, string> = {
  'moderators.manage': 'Gérer les modérateurs',
  'sanctions.long': 'Sanctions longues',
};

/** Ce que la capacité permet, une ligne sous la case. */
export const CAPABILITY_HINTS: Record<Capability, string> = {
  'moderators.manage': 'Nommer et retirer tous les modérateurs',
  'sanctions.long': 'Au-delà de 30 jours, ou sans fin',
};

/**
 * Les deux autres capacités de la liste fermée (decisions.md, D2), montrées grisées : elles
 * viendront avec leurs fonctions (consultation de l'e-mail, circuit de validation des parkings).
 */
export const UPCOMING_CAPABILITIES: readonly { label: string; hint: string }[] = [
  {
    label: 'Agir sur les parkings sans validation',
    hint: 'Corriger, fusionner, masquer directement',
  },
  {
    label: 'Voir l’e-mail d’un compte',
    hint: 'Motif demandé à chaque consultation, écrit au journal',
  },
];

/** Toutes les capacités de la liste fermée, à venir comprises (« 2 sur 4 »). */
export const CAPABILITY_COUNT = Object.keys(CAPABILITY_HINTS).length + UPCOMING_CAPABILITIES.length;

export const isCapability = (value: string): value is Capability => value in CAPABILITY_LABELS;
