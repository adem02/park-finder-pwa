import { DomainError } from '../shared/domain-error';
import { err, ok, type Result } from '../shared/result';
import type { Capability, CapabilityGrant, TeamRole } from './moderation';

/**
 * L'onglet « Équipe » (PR 13) : qui est dans l'équipe, trouver une personne, nommer, retirer,
 * régler les capacités d'un admin. L'API décide de tout et répond « ai-je le droit ? »
 * (`canRemove`, `canAppointAs`) ; ici, seulement ce qui se juge sans elle (motif, plan des cases).
 */
export type AppointableRole = 'moderator' | 'admin';
export type TeamMemberRole = Exclude<TeamRole, 'user'>;

/** Qui a donné le rôle : un membre (pseudo null : compte supprimé depuis), ou le workflow GitHub. */
export type TeamGrantor =
  | { readonly kind: 'user'; readonly id: string; readonly username: string | null }
  | { readonly kind: 'workflow'; readonly login: string };

export interface TeamMember {
  readonly userId: string;
  readonly username: string;
  readonly role: TeamMemberRole;
  /** ISO 8601. */
  readonly grantedAt: string;
  readonly grantedBy: TeamGrantor;
  readonly canRemove: boolean;
  /** Les capacités d'un admin, vues par le super-admin ; vide sinon. */
  readonly capabilities: readonly CapabilityGrant[];
}

export interface PersonSearchResult {
  readonly userId: string;
  readonly username: string;
  readonly role: TeamRole;
  /** Parole coupée en ce moment : on ne la nomme pas (D7). */
  readonly isMuted: boolean;
  /** Les rôles que je peux lui donner maintenant. */
  readonly canAppointAs: readonly AppointableRole[];
}

/** La recherche part à partir de 2 caractères (comme l'API). */
export const PERSON_SEARCH_MIN_LENGTH = 2;
export const TEAM_REASON_MAX_LENGTH = 500;

export class InvalidTeamReasonError extends DomainError {
  readonly kind = 'InvalidTeamReason';

  constructor() {
    super(`Un motif est nécessaire, ${TEAM_REASON_MAX_LENGTH} caractères au plus.`);
  }
}

/**
 * Le motif d'un changement de pouvoir (nommer, retirer, capacités) : obligatoire dans l'écran, pour
 * que le journal dise toujours pourquoi (decisions.md, PR 13). L'API l'accepte vide.
 */
export function teamReason(raw: string): Result<string, InvalidTeamReasonError> {
  const reason = raw.trim();
  return reason.length === 0 || reason.length > TEAM_REASON_MAX_LENGTH
    ? err(new InvalidTeamReasonError())
    : ok(reason);
}

/** Une ligne du formulaire des capacités : cochée ou non, et le jour de fin (AAAA-MM-JJ) ou rien. */
export interface CapabilityRow {
  readonly name: Capability;
  readonly enabled: boolean;
  readonly endDay: string | null;
}

export type CapabilityChange =
  | { readonly kind: 'grant'; readonly name: Capability; readonly expiresAt: string | null }
  | { readonly kind: 'revoke'; readonly name: Capability };

/** Le jour local (AAAA-MM-JJ) d'une date ISO : ce que montre le champ date. */
export function dayOf(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Fin du jour choisi, heure locale : la capacité vaut jusqu'au soir de ce jour. */
export function endOfDay(day: string): string {
  return new Date(`${day}T23:59:59`).toISOString();
}

/** Les lignes du formulaire, telles que l'admin les a aujourd'hui. */
export function capabilityRowsOf(
  all: readonly Capability[],
  current: readonly CapabilityGrant[],
): CapabilityRow[] {
  return all.map((name) => {
    const grant = current.find((item) => item.name === name);
    return {
      name,
      enabled: grant !== undefined,
      endDay: grant?.expiresAt ? dayOf(grant.expiresAt) : null,
    };
  });
}

/**
 * Ce qu'« Enregistrer » envoie : un appel par case changée (decisions.md, PR 13). Une case cochée
 * dont le jour de fin n'a pas bougé n'envoie rien ; un nouveau jour ré-accorde avec cette date.
 */
export function planCapabilityChanges(
  current: readonly CapabilityGrant[],
  rows: readonly CapabilityRow[],
): CapabilityChange[] {
  return rows.flatMap((row): CapabilityChange[] => {
    const grant = current.find((item) => item.name === row.name);
    if (!row.enabled) return grant ? [{ kind: 'revoke', name: row.name }] : [];
    const currentDay = grant?.expiresAt ? dayOf(grant.expiresAt) : null;
    if (grant && currentDay === row.endDay) return [];
    return [
      {
        kind: 'grant',
        name: row.name,
        expiresAt: row.endDay ? endOfDay(row.endDay) : null,
      },
    ];
  });
}
