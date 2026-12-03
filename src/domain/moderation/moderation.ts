import type { ProblemReason } from '../report/problem-report';

/**
 * La modération vue par la PWA (docs/moderation-domain.md). Les motifs d'une décision sont ceux
 * des signalements : un seul jeu de libellés dans l'interface.
 */
export type ModerationReason = ProblemReason;

/** Une décision sur un contenu : masqué (commentaire, photo) ou « à vérifier » (parking). */
export interface ContentModeration {
  readonly reason: ModerationReason;
  readonly note: string | null;
}

/** Parking « à vérifier » : bandeau pour tous, motif et note publics (decisions.md, PR 7b). */
export interface ParkingVerification extends ContentModeration {
  /** ISO 8601. */
  readonly since: string;
}

export type TeamRole = 'user' | 'moderator' | 'admin' | 'super_admin';

/** Une capacité accordée à un admin par le super-admin (decisions.md, PR 12). */
export const CAPABILITIES = ['moderators.manage', 'sanctions.long'] as const;
export type Capability = (typeof CAPABILITIES)[number];

export interface CapabilityGrant {
  readonly name: Capability;
  /** ISO 8601 ; null : sans date de fin. */
  readonly expiresAt: string | null;
}

export interface TeamAccessSnapshot {
  readonly role: TeamRole;
  readonly permissions: readonly string[];
  /** Admin seulement : ses capacités en vigueur (absent des API antérieures à la PR 12). */
  readonly capabilities?: readonly CapabilityGrant[];
}

/**
 * Ce que l'interface peut montrer selon le rôle. L'API revérifie chaque requête : ceci ne protège
 * rien, il évite seulement d'afficher un bouton qui serait refusé.
 */
export class TeamAccess {
  private constructor(private readonly snapshot: TeamAccessSnapshot) {}

  static fromSnapshot(snapshot: TeamAccessSnapshot): TeamAccess {
    return new TeamAccess(snapshot);
  }

  static plainUser(): TeamAccess {
    return new TeamAccess({ role: 'user', permissions: [] });
  }

  get role(): TeamRole {
    return this.snapshot.role;
  }

  isTeamMember(): boolean {
    return this.snapshot.role !== 'user';
  }

  /**
   * Bouton « Modération » du profil (file des signalements, sanctions en cours) : admin et
   * super-admin. Le modérateur agit depuis les fiches (decisions.md, révision après les maquettes).
   */
  hasModerationView(): boolean {
    return this.snapshot.role === 'admin' || this.snapshot.role === 'super_admin';
  }

  can(permission: string): boolean {
    return this.snapshot.permissions.includes(permission);
  }

  /**
   * Onglet « Équipe » : qui nomme des modérateurs (le super-admin, ou un admin qui en a reçu la
   * capacité). Le super-admin y règle aussi les admins et leurs capacités (`admins.manage`).
   */
  hasTeamTab(): boolean {
    return this.can('moderators.manage');
  }

  get capabilities(): readonly CapabilityGrant[] {
    return this.snapshot.capabilities ?? [];
  }

  toSnapshot(): TeamAccessSnapshot {
    return this.snapshot;
  }
}

/** Une sanction telle que la voit la personne sanctionnée (jamais son auteur). */
export interface OwnSanction {
  /** Référence à donner pour contester (decisions.md, P4 n° 5b). */
  readonly id: string;
  readonly type: 'warning' | 'mute';
  readonly reason: string;
  /** ISO 8601. */
  readonly startsAt: string;
  /** ISO 8601 ; null pour un avertissement, ou une parole coupée sans date de fin. */
  readonly endsAt: string | null;
}

/** Une décision prise sur l'un de ses propres contenus. */
export interface OwnContentDecision {
  readonly kind: 'comment' | 'photo' | 'parking';
  readonly parkingId: string;
  readonly commentId: string | null;
  readonly photoId: string | null;
  readonly state: 'hidden' | 'to_verify';
  readonly reason: ModerationReason;
  readonly note: string | null;
  /** ISO 8601. */
  readonly decidedAt: string;
}

export interface ModerationPanelSnapshot {
  readonly sanctions: readonly OwnSanction[];
  readonly decisions: readonly OwnContentDecision[];
}

/** L'encart « Modération » du profil, et ce qu'il interdit (parole coupée). */
export class ModerationPanel {
  private constructor(private readonly snapshot: ModerationPanelSnapshot) {}

  static fromSnapshot(snapshot: ModerationPanelSnapshot): ModerationPanel {
    return new ModerationPanel(snapshot);
  }

  static empty(): ModerationPanel {
    return new ModerationPanel({ sanctions: [], decisions: [] });
  }

  get sanctions(): readonly OwnSanction[] {
    return this.snapshot.sanctions;
  }

  get decisions(): readonly OwnContentDecision[] {
    return this.snapshot.decisions;
  }

  isEmpty(): boolean {
    return this.snapshot.sanctions.length === 0 && this.snapshot.decisions.length === 0;
  }

  /** La parole coupée en cours à `now`, s'il y en a une (l'API ne renvoie que celles en vigueur). */
  activeMute(now: Date): OwnSanction | null {
    return (
      this.snapshot.sanctions.find(
        (sanction) =>
          sanction.type === 'mute' &&
          (sanction.endsAt === null || new Date(sanction.endsAt).getTime() > now.getTime()),
      ) ?? null
    );
  }

  toSnapshot(): ModerationPanelSnapshot {
    return this.snapshot;
  }
}
